"use client";

// 목표 대회 D-day입니다. 대회를 여러 개 넣을 수 있고, 대회마다 "D-45"처럼 보여 줍니다.
// 날짜가 가까운 대회부터 보이고, 지난 대회는 흐리게 맨 뒤에 둡니다.
// 대회 목록은 이 브라우저의 저장소(localStorage)에 남습니다.

import { useId, useState, useSyncExternalStore } from "react";
import {
  RACE_KEY,
  localDate,
  readStorage,
  subscribe,
  subscribeClock,
  writeStorage,
} from "./training-timeline";

type Race = { id: string; name: string; date: string };

const isRaceLike = (value: unknown): value is { name: string; date: string } =>
  !!value &&
  typeof value === "object" &&
  typeof (value as Race).name === "string" &&
  typeof (value as Race).date === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test((value as Race).date);

// 글자를 대회 목록으로 바꿉니다.
// 예전에는 대회를 1건만 저장했으므로, 그 모양이면 1건짜리 목록으로 바꿔 읽습니다.
function toRaces(saved: string): Race[] {
  try {
    const value: unknown = JSON.parse(saved);
    if (Array.isArray(value)) {
      return value.filter(isRaceLike).map((race, i) => ({
        id: typeof (race as Race).id === "string" ? (race as Race).id : `r-${i}`,
        name: race.name,
        date: race.date,
      }));
    }
    if (isRaceLike(value)) {
      return [{ id: "r-0", name: value.name, date: value.date }];
    }
  } catch {
    // 못 읽으면 대회 없음
  }
  return [];
}

// 두 날짜("2026-12-08", "2027-03-01") 사이가 며칠인지 셉니다.
function daysBetween(from: string, to: string) {
  const toUtc = (date: string) => {
    const [y, m, d] = date.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
}

// "2027-03-01"을 "2027년 3월 1일 (월)"로 보여 줍니다.
function formatFullDate(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function RaceDday() {
  const races = toRaces(
    useSyncExternalStore(
      subscribe,
      () => readStorage(RACE_KEY, "[]"),
      () => "[]",
    ),
  );
  const today = useSyncExternalStore(subscribeClock, localDate, () => "");
  // 고치는 중인 대회 번호. "new"면 새 대회를 적는 중, null이면 아무것도 안 고침
  const [editingId, setEditingId] = useState<string | null>(null);

  // 다가오는 대회는 가까운 순서, 지난 대회는 그 뒤에 최근 순서
  const upcoming = races
    .filter((race) => !today || race.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const past = races
    .filter((race) => today && race.date < today)
    .sort((a, b) => b.date.localeCompare(a.date));

  function saveRace(race: Race) {
    const exists = races.some((saved) => saved.id === race.id);
    writeStorage(
      RACE_KEY,
      exists
        ? races.map((saved) => (saved.id === race.id ? race : saved))
        : [...races, race],
    );
    setEditingId(null);
  }

  function removeRace(id: string) {
    if (window.confirm("이 대회를 지울까요?")) {
      writeStorage(
        RACE_KEY,
        races.filter((race) => race.id !== id),
      );
      setEditingId(null);
    }
  }

  const renderRace = (race: Race, isPast: boolean) => {
    if (editingId === race.id) {
      return (
        <RaceForm
          key={race.id}
          initial={race}
          onSave={saveRace}
          onCancel={() => setEditingId(null)}
          onRemove={() => removeRace(race.id)}
        />
      );
    }
    // D-day 글자: 대회 전이면 D-45, 당일이면 D-DAY, 지났으면 D+3
    const days = today ? daysBetween(today, race.date) : null;
    const dday =
      days === null
        ? ""
        : days > 0
          ? `D-${days}`
          : days === 0
            ? "D-DAY"
            : `D+${-days}`;
    return (
      <li
        key={race.id}
        className={`inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-black/45 px-4 py-2 backdrop-blur-sm ${isPast ? "opacity-60" : ""}`}
      >
        <span className="font-bold text-white">🏁 {race.name}</span>
        <span
          className={`font-bold tracking-tight ${isPast ? "text-lg text-white/80" : "text-2xl text-amber-300"}`}
        >
          {dday}
        </span>
        <span className="text-sm font-medium text-white">
          {formatFullDate(race.date)}
          {/* 지난 대회는 "지난 대회" 글자에만 가운데 줄을 긋습니다. */}
          {isPast && (
            <>
              {" · "}
              <span className="line-through">지난 대회</span>
            </>
          )}
        </span>
        <button
          type="button"
          onClick={() => setEditingId(race.id)}
          className="rounded-md px-2 py-0.5 text-xs font-semibold text-white/90 hover:bg-white/15 hover:text-white"
        >
          수정
        </button>
      </li>
    );
  };

  return (
    <div className="mt-5">
      {races.length > 0 && (
        <ul className="flex flex-col items-start gap-2">
          {upcoming.map((race) => renderRace(race, false))}
          {past.map((race) => renderRace(race, true))}
        </ul>
      )}

      {editingId === "new" ? (
        <RaceForm
          onSave={saveRace}
          onCancel={() => setEditingId(null)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setEditingId("new")}
          className={`rounded-full border border-white/50 bg-black/20 px-4 py-1.5 text-sm font-medium text-white backdrop-blur-sm transition hover:bg-black/35 ${races.length > 0 ? "mt-2" : ""}`}
        >
          {races.length > 0 ? (
            "+ 대회 추가"
          ) : (
            <span className="inline-flex items-center gap-1.5 font-bold">
              <GreenMountain />
              {/* 글자가 타원 안에서 살짝 위로 떠 보여서 1픽셀 내립니다. */}
              <span className="translate-y-px">대회 일정 추가</span>
            </span>
          )}
        </button>
      )}
    </div>
  );
}

// 녹색 산 그림. 이모지는 컴퓨터마다 색이 달라서 직접 그렸습니다.
// 빛이 왼쪽 위에서 비친다고 보고, 산마다 밝은 왼쪽 면과 그늘진 오른쪽 면을 나눠
// 칠해서 입체(3D)처럼 보이게 합니다.
function GreenMountain() {
  // 그라데이션(색이 점점 바뀌는 칠) 이름이 다른 그림과 겹치지 않게 고유 번호를 붙입니다.
  // 번호에 들어갈 수 있는 특수 문자는 빼서, 그림이 색을 못 찾는 일이 없게 합니다.
  const id = `mt${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg
      viewBox="0 0 24 16"
      className="h-5 w-7 drop-shadow-[0_1px_1px_rgba(0,0,0,0.5)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-front-lit`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#86efac" />
          <stop offset="1" stopColor="#16a34a" />
        </linearGradient>
        <linearGradient id={`${id}-front-shade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#15803d" />
          <stop offset="1" stopColor="#14532d" />
        </linearGradient>
        <linearGradient id={`${id}-back-lit`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bbf7d0" />
          <stop offset="1" stopColor="#4ade80" />
        </linearGradient>
        <linearGradient id={`${id}-back-shade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#22c55e" />
          <stop offset="1" stopColor="#166534" />
        </linearGradient>
      </defs>
      {/* 뒤쪽 작은 산: 밝은 면, 그늘 면 */}
      <path d="M10 16 L17 5 L15.5 16 Z" fill={`url(#${id}-back-lit)`} />
      <path d="M15.5 16 L17 5 L24 16 Z" fill={`url(#${id}-back-shade)`} />
      {/* 앞쪽 큰 산: 밝은 면, 그늘 면 */}
      <path d="M0 16 L8 2 L6.5 16 Z" fill={`url(#${id}-front-lit)`} />
      <path d="M6.5 16 L8 2 L16 16 Z" fill={`url(#${id}-front-shade)`} />
    </svg>
  );
}

// 대회 이름과 날짜를 적는 칸. initial이 있으면 그 대회를 고칩니다.
function RaceForm({
  initial,
  onSave,
  onCancel,
  onRemove,
}: {
  initial?: Race;
  onSave: (race: Race) => void;
  onCancel: () => void;
  onRemove?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [date, setDate] = useState(initial?.date ?? "");
  const [error, setError] = useState("");

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return setError("대회 이름을 적어 주세요.");
    if (!date) return setError("대회 날짜를 골라 주세요.");
    onSave({ id: initial?.id ?? `r-${Date.now()}`, name: name.trim(), date });
  }

  const inputClass =
    "mt-1 w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-stone-800 placeholder:text-stone-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-200 focus:outline-none";

  return (
    <form
      onSubmit={save}
      className="mt-2 w-full space-y-3 rounded-xl bg-white/95 p-4 text-sm text-stone-800 shadow-lg"
    >
      {initial && <p className="text-base font-semibold">🏁 대회 수정</p>}
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="font-medium text-stone-700">대회 이름</span>
          <input
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError("");
            }}
            maxLength={30}
            placeholder="예: ○○ 트레일 50k"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="font-medium text-stone-700">날짜</span>
          <input
            type="date"
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              setError("");
            }}
            className={inputClass}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="font-medium text-red-600">
          {error}
        </p>
      )}
      <div className="flex items-center gap-2">
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="mr-auto text-xs font-medium text-stone-400 hover:text-red-600"
          >
            대회 지우기
          </button>
        )}
        <button
          type="button"
          onClick={onCancel}
          className="ml-auto rounded-full border border-stone-300 bg-white px-4 py-1.5 font-medium text-stone-600 hover:bg-stone-50"
        >
          취소
        </button>
        <button
          type="submit"
          className="rounded-full bg-teal-600 px-4 py-1.5 font-semibold text-white hover:bg-teal-700"
        >
          저장
        </button>
      </div>
    </form>
  );
}
