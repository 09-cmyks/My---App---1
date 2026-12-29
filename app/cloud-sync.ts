// 이 브라우저의 기록(localStorage)과 Supabase(인터넷에 있는 저장소)를 맞추는 부분입니다.
//
// 항목(완료 체크, 일정, 대회 …)마다 세 가지를 견줍니다.
//   - 이 기기의 값 / 클라우드의 값 / 마지막으로 맞췄을 때의 값(기준)
// 한쪽만 바뀌었으면 바뀐 쪽을 따르고, 양쪽이 다르게 바뀌었으면 사용자에게 고르게 합니다.

import type { SupabaseClient } from "@supabase/supabase-js";

const TABLE = "training_data";
const STATE_KEY = "training-sync-state"; // 마지막으로 맞춘 계정과 값

type SyncState = { userId: string; base: Record<string, string> };
export type Choice = "cloud" | "device";
export type SyncResult = {
  conflicts: string[]; // 양쪽이 달라서 골라야 하는 항목
  changedDevice: boolean; // 이 기기의 값이 바뀌었는지
};

// 객체 안의 순서만 다른 값은 같은 글자가 되게 합니다. (Supabase는 순서를 바꿔서 돌려줍니다)
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      : v,
  );
}

function readDevice(key: string): string | undefined {
  const raw = localStorage.getItem(key);
  if (raw === null) return undefined;
  try {
    return canonical(JSON.parse(raw));
  } catch {
    return undefined; // 못 읽는 값은 없는 것으로 봅니다.
  }
}

function readState(): SyncState | null {
  try {
    const value = JSON.parse(localStorage.getItem(STATE_KEY) ?? "null");
    return value && typeof value.userId === "string" && value.base
      ? (value as SyncState)
      : null;
  } catch {
    return null;
  }
}

// 이 브라우저의 기록이 다른 계정의 것인지 봅니다.
export function belongsToOther(userId: string) {
  const state = readState();
  return state !== null && state.userId !== userId;
}

// 이 브라우저의 기록을 비웁니다. (다른 계정으로 바꿀 때)
export function clearDevice(keys: readonly string[]) {
  for (const key of keys) localStorage.removeItem(key);
  localStorage.removeItem(STATE_KEY);
}

export async function syncOnce(
  client: SupabaseClient,
  userId: string,
  keys: readonly string[],
  choice?: Choice,
): Promise<SyncResult> {
  const { data, error } = await client
    .from(TABLE)
    .select("key,value")
    .eq("user_id", userId);
  if (error) throw error;

  const cloud = new Map<string, string>(
    data.map((row) => [row.key as string, canonical(row.value)]),
  );
  const state = readState();
  const base = state?.userId === userId ? { ...state.base } : {};
  const conflicts: string[] = [];
  const upload: [string, string][] = [];
  const remove: string[] = [];
  let changedDevice = false;

  const setBase = (key: string, value: string | undefined) => {
    if (value === undefined) delete base[key];
    else base[key] = value;
  };

  for (const key of keys) {
    const mine = readDevice(key);
    const theirs = cloud.get(key);
    if (mine === theirs) {
      setBase(key, mine);
      continue;
    }

    let use: Choice | undefined;
    if (mine === base[key]) use = "cloud";
    else if (theirs === base[key]) use = "device";
    else use = choice;

    if (use === undefined) {
      conflicts.push(key);
    } else if (use === "cloud") {
      if (theirs === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, theirs);
      setBase(key, theirs);
      changedDevice = true;
    } else if (mine === undefined) {
      remove.push(key);
    } else {
      upload.push([key, mine]);
    }
  }

  const saveState = () =>
    localStorage.setItem(STATE_KEY, JSON.stringify({ userId, base }));
  saveState();

  // 클라우드에 올린 것이 확인된 다음에만 "맞췄다"고 적습니다.
  if (upload.length > 0) {
    const { error: uploadError } = await client.from(TABLE).upsert(
      upload.map(([key, value]) => ({
        user_id: userId,
        key,
        value: JSON.parse(value),
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "user_id,key" },
    );
    if (uploadError) throw uploadError;
    for (const [key, value] of upload) setBase(key, value);
    saveState();
  }
  if (remove.length > 0) {
    const { error: removeError } = await client
      .from(TABLE)
      .delete()
      .eq("user_id", userId)
      .in("key", remove);
    if (removeError) throw removeError;
    for (const key of remove) setBase(key, undefined);
    saveState();
  }

  return { conflicts, changedDevice };
}
