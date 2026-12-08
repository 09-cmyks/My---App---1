"use client";

// 목표 대회 D-day입니다. 대회 이름과 날짜를 적으면 제목 아래에 "D-45"처럼 보여 줍니다.
// 대회 정보는 이 브라우저의 저장소(localStorage)에 남습니다.

import { useState, useSyncExternalStore } from "react";
import {
  RACE_KEY,
  localDate,
  readStorage,
  subscribe,
  subscribeClock,
  writeStorage,
} from "./training-timeline";

type Race = { name: string; date: string };

// 글자를 대회 정보로 바꿉니다. 모양이 이상하면 "대회 없음"으로 봅니다.
function toRace(saved: string): Race | null {
  try {
    const value = JSON.parse(saved) as Partial<Race> | null;
    if (
      value &&
      typeof value.name === "string" &&
      typeof value.date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value.date)
    ) {
      return { name: value.name, date: value.date };
    }
  } catch {
    // 못 읽으면 대회 없음
  }
  return null;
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
  const race = toRace(
    useSyncExternalStore(
      subscribe,
      () => readStorage(RACE_KEY, "null"),
      () => "null",
    ),
  );
  const today = useSyncExternalStore(subscribeClock, localDate, () => "");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState("");

  function startEditing() {
    setName(race?.name ?? "");
    setDate(race?.date ?? "");
    setError("");
    setEditing(true);
  }

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return setError("대회 이름을 적어 주세요.");
    if (!date) return setError("대회 날짜를 골라 주세요.");
    writeStorage(RACE_KEY, { name: name.trim(), date });
    setEditing(false);
  }

  function remove() {
    if (window.confirm("목표 대회를 지울까요?")) {
      writeStorage(RACE_KEY, null);
      setEditing(false);
    }
  }

  if (editing) {
    const inputClass =
      "mt-1 w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-stone-800 placeholder:text-stone-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-200 focus:outline-none";
    return (
      <form
        onSubmit={save}
        className="mt-5 space-y-3 rounded-xl bg-white/95 p-4 text-sm text-stone-800 shadow-lg"
      >
        <p className="text-base font-semibold">🏁 목표 대회</p>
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
          {race && (
            <button
              type="button"
              onClick={remove}
              className="mr-auto text-xs font-medium text-stone-400 hover:text-red-600"
            >
              대회 지우기
            </button>
          )}
          <button
            type="button"
            onClick={() => setEditing(false)}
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

  if (!race) {
    return (
      <button
        type="button"
        onClick={startEditing}
        className="mt-5 rounded-full border border-white/50 bg-black/20 px-4 py-1.5 text-sm font-medium text-white backdrop-blur-sm transition hover:bg-black/35"
      >
        🏁 목표 대회 정하기
      </button>
    );
  }

  // D-day 글자: 대회 전이면 D-45, 당일이면 D-DAY, 지났으면 D+3
  const days = today ? daysBetween(today, race.date) : null;
  const dday =
    days === null ? "" : days > 0 ? `D-${days}` : days === 0 ? "D-DAY" : `D+${-days}`;

  return (
    <div className="mt-5 inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-black/30 px-4 py-2.5 backdrop-blur-sm">
      <span className="font-semibold">🏁 {race.name}</span>
      <span className="text-2xl font-bold tracking-tight text-amber-300">
        {dday}
      </span>
      <span className="text-sm text-white/80">{formatFullDate(race.date)}</span>
      <button
        type="button"
        onClick={startEditing}
        className="rounded-md px-2 py-0.5 text-xs font-medium text-white/70 hover:bg-white/15 hover:text-white"
      >
        수정
      </button>
    </div>
  );
}
