"use client";

// 로그인 칸입니다. 로그인하면 기록이 Supabase(인터넷에 있는 저장소)에도 저장되어
// 폰과 컴퓨터에서 같은 기록을 볼 수 있습니다. 로그인하지 않으면 예전처럼 이 브라우저에만 남습니다.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import {
  belongsToOther,
  clearDevice,
  syncOnce,
  type Choice,
} from "./cloud-sync";
import { BACKUP_KEYS, CHANGE_EVENT, subscribe } from "./training-timeline";

// 연결 정보는 Vercel의 Environment Variables(환경 변수)에서 가져옵니다.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

let client: SupabaseClient | null = null;
function getClient() {
  if (!url || !publishableKey) return null;
  client ??= createClient(url, publishableKey);
  return client;
}

function authMessage(code: string | undefined) {
  switch (code) {
    case "invalid_credentials":
      return "이메일이나 비밀번호가 맞지 않아요.";
    case "email_not_confirmed":
      return "메일함에서 확인 링크를 먼저 눌러 주세요.";
    case "user_already_exists":
      return "이미 가입한 이메일이에요. 로그인을 눌러 주세요.";
    case "weak_password":
      return "비밀번호가 너무 짧거나 쉬워요.";
    case "signup_disabled":
      return "지금은 새로 가입할 수 없어요.";
    case "over_email_send_rate_limit":
      return "확인 메일을 너무 자주 보냈어요. 한 시간쯤 뒤에 다시 해 주세요.";
    default:
      return "잘 되지 않았어요. 인터넷 연결을 확인하고 다시 해 주세요.";
  }
}

const buttonClass =
  "rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm font-medium text-stone-700 transition hover:border-teal-400 hover:text-teal-700 disabled:opacity-50";
const inputClass =
  "w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-stone-800 focus:border-teal-500 focus:ring-2 focus:ring-teal-200 focus:outline-none";

type User = { id: string; email: string };

export function CloudPanel() {
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  // 로그인 상태가 바뀌면 따라갑니다. 새로 고침해도 로그인이 유지됩니다.
  useEffect(() => {
    const supabase = getClient();
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user;
      setUser((old) =>
        old?.id === next?.id
          ? old
          : next
            ? { id: next.id, email: next.email ?? "" }
            : null,
      );
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!url || !publishableKey) {
    return (
      <p className="text-sm text-stone-600">
        아직 Supabase에 연결되지 않아, 기록은 이 브라우저에만 저장됩니다.
      </p>
    );
  }

  if (user) return <SyncStatus key={user.id} user={user} />;

  async function submit(kind: "login" | "signup") {
    const supabase = getClient();
    if (!supabase) return;
    if (!email.trim() || !password) {
      setMessage("이메일과 비밀번호를 적어 주세요.");
      return;
    }
    setBusy(true);
    setMessage("");
    const credentials = { email: email.trim(), password };
    const { data, error } =
      kind === "login"
        ? await supabase.auth.signInWithPassword(credentials)
        : await supabase.auth.signUp({
            ...credentials,
            options: { emailRedirectTo: window.location.origin },
          });
    setBusy(false);
    if (error) setMessage(authMessage(error.code));
    else {
      setPassword("");
      if (!data.session) {
        setMessage(
          "확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요. 이미 가입했다면 바로 로그인하면 돼요.",
        );
      }
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit("login");
      }}
      className="space-y-3 text-sm"
    >
      <p className="text-stone-600">
        지금은 이 브라우저에만 저장됩니다. 로그인하면 다른 기기에서도 같은 기록을
        볼 수 있어요.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="font-medium text-stone-700">이메일</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={`mt-1 ${inputClass}`}
          />
        </label>
        <label className="block">
          <span className="font-medium text-stone-700">비밀번호</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={`mt-1 ${inputClass}`}
          />
        </label>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={buttonClass}>
          로그인
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void submit("signup")}
          className={buttonClass}
        >
          처음이면 가입하기
        </button>
      </div>
      {message && (
        <p role="status" className="text-teal-700">
          {message}
        </p>
      )}
    </form>
  );
}

type Status = "syncing" | "saved" | "error" | "conflict" | "other";

function SyncStatus({ user }: { user: User }) {
  const [status, setStatus] = useState<Status>("syncing");
  const syncRef = useRef<(choice?: Choice) => Promise<boolean>>(
    async () => false,
  );

  useEffect(() => {
    const supabase = getClient();
    if (!supabase) return;
    let stopped = false;
    let timer: number | undefined;
    let queue: Promise<unknown> = Promise.resolve();

    async function run(choice?: Choice) {
      if (!supabase || stopped) return false;
      if (belongsToOther(user.id)) {
        setStatus("other");
        return false;
      }
      try {
        const result = await syncOnce(supabase, user.id, BACKUP_KEYS, choice);
        // 받아온 값으로 화면을 다시 그립니다.
        if (result.changedDevice) window.dispatchEvent(new Event(CHANGE_EVENT));
        if (!stopped) setStatus(result.conflicts.length ? "conflict" : "saved");
        return result.conflicts.length === 0;
      } catch {
        if (!stopped) setStatus("error");
        return false;
      }
    }

    // 맞추기는 한 번에 하나씩, 차례대로 합니다.
    function sync(choice?: Choice) {
      const next = queue.then(() => run(choice));
      queue = next;
      return next;
    }
    syncRef.current = sync;

    // 기록을 바꾸면 잠깐 모았다가 저장합니다.
    function soon() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void sync(), 800);
    }
    // 앱으로 돌아오면 다른 기기에서 바꾼 것을 받아오고, 떠날 때는 바로 저장합니다.
    function now() {
      window.clearTimeout(timer);
      void sync();
    }

    void sync();
    const unsubscribe = subscribe(soon);
    document.addEventListener("visibilitychange", now);
    window.addEventListener("online", now);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      unsubscribe();
      document.removeEventListener("visibilitychange", now);
      window.removeEventListener("online", now);
    };
  }, [user.id]);

  async function logout() {
    const saved = await syncRef.current();
    if (
      !saved &&
      !window.confirm(
        "아직 클라우드에 저장되지 않은 기록이 있을 수 있어요. 그래도 로그아웃할까요? 기록은 이 브라우저에 남아 있어요.",
      )
    ) {
      return;
    }
    await getClient()?.auth.signOut({ scope: "local" });
  }

  function choose(choice: Choice) {
    const question =
      choice === "cloud"
        ? "서로 다른 항목을 클라우드의 기록으로 바꿀까요? 이 기기에만 있던 내용은 사라져요."
        : "서로 다른 항목을 이 기기의 기록으로 바꿀까요? 클라우드에만 있던 내용은 사라져요.";
    if (window.confirm(question)) void syncRef.current(choice);
  }

  return (
    <div className="space-y-2 text-sm">
      <p className="text-stone-600">{user.email} 계정으로 로그인했어요.</p>
      <p role="status" className="text-teal-700">
        {status === "syncing" && "기록을 맞추는 중이에요…"}
        {status === "saved" && "✓ 클라우드에 저장됐어요."}
        {status === "error" &&
          "클라우드에 저장하지 못했어요. 기록은 이 브라우저에 남아 있어요."}
        {status === "conflict" &&
          "이 기기와 클라우드의 기록이 서로 달라요. 어느 쪽을 쓸지 골라 주세요. 걱정되면 먼저 백업을 내려받으세요."}
        {status === "other" &&
          "이 브라우저에는 다른 계정의 기록이 남아 있어요. 비우면 지금 계정의 기록을 불러옵니다."}
      </p>
      <div className="flex flex-wrap gap-2">
        {status === "conflict" && (
          <>
            <button
              type="button"
              onClick={() => choose("cloud")}
              className={buttonClass}
            >
              클라우드 기록 쓰기
            </button>
            <button
              type="button"
              onClick={() => choose("device")}
              className={buttonClass}
            >
              이 기기 기록 쓰기
            </button>
          </>
        )}
        {status === "other" && (
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  "이 브라우저에 남은 다른 계정의 기록을 비울까요?",
                )
              ) {
                clearDevice(BACKUP_KEYS);
                window.dispatchEvent(new Event(CHANGE_EVENT));
                void syncRef.current();
              }
            }}
            className={buttonClass}
          >
            비우고 불러오기
          </button>
        )}
        {status === "error" && (
          <button
            type="button"
            onClick={() => void syncRef.current()}
            className={buttonClass}
          >
            다시 저장하기
          </button>
        )}
        <button
          type="button"
          onClick={() => void logout()}
          className={buttonClass}
        >
          로그아웃
        </button>
      </div>
    </div>
  );
}
