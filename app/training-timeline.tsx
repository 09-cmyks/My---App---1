"use client";

// 훈련 타임라인입니다. 구간마다 "완료" 체크 칸이 있고,
// 완료한 구간은 실제로 달린 거리를 고쳐 적을 수 있습니다.
// 체크와 실제 거리는 이 브라우저의 저장소(localStorage)에 남아서 새로 고침해도 그대로입니다.

import { useSyncExternalStore } from "react";
import type { Activity, Segment } from "@/data/sample-activities";

type TimelineItem = Activity & {
  dateLabel: string; // 화면에 보여 줄 날짜 (예: 12월 5일 (토))
};

// 브라우저 저장소에서 쓰는 이름
const DONE_KEY = "training-done"; // 완료한 구간 번호 목록. 예: ["3-trail","1"]
const ACTUAL_KEY = "training-actual-km"; // 실제 달린 거리. 예: {"3-trail":24}
// 같은 창 안에서 저장 값이 바뀌었음을 알리는 신호 이름
const CHANGE_EVENT = "training-done-change";

// 저장된 값이 바뀌면 화면을 다시 그리도록 알림을 받습니다.
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange); // 다른 탭에서 바꿨을 때
  window.addEventListener(CHANGE_EVENT, onChange); // 이 탭에서 바꿨을 때
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

// 저장소에서 글자를 그대로 읽습니다. 없거나 못 읽으면 기본값을 돌려줍니다.
function readStorage(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

// 저장소에 쓰고, 화면에 "바뀌었어요"라고 알립니다.
function writeStorage(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장소를 쓸 수 없는 브라우저면 조용히 넘어갑니다.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

// 글자를 구간 번호 목록으로 바꿉니다. 이상한 값이면 빈 목록으로 봅니다.
function toIdList(saved: string): string[] {
  try {
    const value: unknown = JSON.parse(saved);
    return Array.isArray(value)
      ? value.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

// 글자를 {구간 번호: 거리} 모양으로 바꿉니다. 이상한 값은 버립니다.
function toKmMap(saved: string): Record<string, number> {
  try {
    const value: unknown = JSON.parse(saved);
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const result: Record<string, number> = {};
    for (const [id, km] of Object.entries(value)) {
      if (typeof km === "number" && Number.isFinite(km) && km >= 0) {
        result[id] = km;
      }
    }
    return result;
  } catch {
    return {};
  }
}

// 거리를 "22k", "7.5k"처럼 보여 줍니다.
function formatKm(km: number) {
  return `${Math.round(km * 10) / 10}k`;
}

export function TrainingTimeline({ items }: { items: TimelineItem[] }) {
  // 서버에서 화면을 미리 만들 때는 저장소가 없으므로 "아무것도 안 함"으로 시작합니다.
  const savedDone = useSyncExternalStore(
    subscribe,
    () => readStorage(DONE_KEY, "[]"),
    () => "[]",
  );
  const savedActual = useSyncExternalStore(
    subscribe,
    () => readStorage(ACTUAL_KEY, "{}"),
    () => "{}",
  );
  const doneIds = toIdList(savedDone);
  const actualKm = toKmMap(savedActual);

  // 구간의 실제 거리: 고쳐 적은 값이 있으면 그것, 없으면 계획 거리
  const kmOf = (segment: Segment) => actualKm[segment.id] ?? segment.km;

  // 훈련 한 건은 구간을 모두 체크해야 "완료"입니다.
  const isItemDone = (item: TimelineItem) =>
    item.segments.every((segment) => doneIds.includes(segment.id));
  const doneCount = items.filter(isItemDone).length;
  const percent = items.length ? Math.round((doneCount / items.length) * 100) : 0;

  // 주간 마일리지: 계획한 거리 합계(목표)와 완료한 구간의 실제 거리 합계
  const allSegments = items.flatMap((item) => item.segments);
  const plannedKm = allSegments.reduce((sum, segment) => sum + segment.km, 0);
  const doneKm = allSegments
    .filter((segment) => doneIds.includes(segment.id))
    .reduce((sum, segment) => sum + kmOf(segment), 0);
  const mileagePercent = plannedKm
    ? Math.min(100, Math.round((doneKm / plannedKm) * 100))
    : 0;
  const diffKm = Math.round((doneKm - plannedKm) * 10) / 10;

  function toggle(id: string) {
    const next = doneIds.includes(id)
      ? doneIds.filter((doneId) => doneId !== id)
      : [...doneIds, id];
    writeStorage(DONE_KEY, next);
  }

  // 실제 거리 칸에서 빠져나올 때 저장합니다.
  function saveActual(segment: Segment, input: HTMLInputElement) {
    const km = Number(input.value);
    if (input.value.trim() === "" || !Number.isFinite(km) || km < 0) {
      input.value = String(kmOf(segment)); // 잘못 적으면 원래 값으로 되돌립니다.
      return;
    }
    const next = { ...actualKm };
    if (km === segment.km) {
      delete next[segment.id]; // 계획과 같으면 따로 적어 둘 필요가 없습니다.
    } else {
      next[segment.id] = Math.round(km * 10) / 10;
    }
    writeStorage(ACTUAL_KEY, next);
  }

  return (
    <>
      {/* 진행 막대: 몇 개를 했는지 한눈에 보여 줍니다. */}
      <div className="mt-6 rounded-xl border border-stone-200 bg-white p-4">
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-medium text-stone-700">실행한 훈련</span>
          <span className="font-semibold text-teal-700">
            {items.length}개 중 {doneCount}개 완료
          </span>
        </div>
        <div
          className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100"
          role="progressbar"
          aria-label="실행한 훈련 비율"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div
            className="h-full rounded-full bg-teal-500 transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {/* 타임라인: 왼쪽 세로 선 위에 기록마다 점을 찍습니다. */}
      <ol className="relative mt-6 ml-3 border-l-2 border-teal-200">
        {items.map((item) => {
          const done = isItemDone(item);
          const hasManySegments = item.segments.length > 1;
          const doneSegments = item.segments.filter((segment) =>
            doneIds.includes(segment.id),
          );

          return (
            <li key={item.id} className="relative pb-8 pl-8 last:pb-0">
              {/* 점: 했으면 청록색 바탕에 ✓, 아직이면 흰 바탕 */}
              <span
                aria-hidden="true"
                className={`absolute top-0.5 -left-[13px] flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs font-bold transition ${
                  done
                    ? "border-teal-500 bg-teal-500 text-white"
                    : "border-teal-300 bg-white text-transparent"
                }`}
              >
                ✓
              </span>

              <time
                dateTime={item.date}
                className="text-sm font-semibold text-teal-700"
              >
                {item.dateLabel}
              </time>

              <div
                className={`mt-2 rounded-xl border p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                  done
                    ? "border-teal-300 bg-teal-50/60"
                    : "border-stone-200 bg-white"
                }`}
              >
                <span className="inline-block rounded-md bg-teal-50 px-2 py-0.5 text-sm font-medium text-teal-800">
                  {item.category}
                </span>

                <h3
                  className={`mt-2 font-semibold whitespace-pre-line ${
                    done ? "text-stone-500" : ""
                  }`}
                >
                  {item.title}
                </h3>
                {item.memo && (
                  <p className="mt-1 text-stone-600">{item.memo}</p>
                )}

                {/* 체크 칸: 카드 맨 아래. 구간마다 하나씩 */}
                <div className="mt-3 flex flex-wrap gap-2">
                  {item.segments.map((segment) => {
                    const segmentDone = doneIds.includes(segment.id);

                    return (
                      <label
                        key={segment.id}
                        className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1 text-sm font-medium transition select-none ${
                          segmentDone
                            ? "border-teal-500 bg-teal-500 text-white"
                            : "border-stone-300 bg-white text-stone-600 hover:border-teal-400"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-teal-700"
                          checked={segmentDone}
                          onChange={() => toggle(segment.id)}
                        />
                        {hasManySegments
                          ? `${segment.label} ${formatKm(segment.km)} 완료`
                          : `완료 · ${formatKm(segment.km)}`}
                      </label>
                    );
                  })}
                </div>

                {/* 실제 거리: 완료한 구간만 보이고, 숫자를 고쳐 적을 수 있습니다. */}
                {doneSegments.length > 0 && (
                  <div className="mt-3 space-y-2 rounded-lg bg-white/80 p-3 text-sm">
                    {doneSegments.map((segment) => {
                      const km = kmOf(segment);
                      const diff = Math.round((km - segment.km) * 10) / 10;
                      const inputId = `actual-${segment.id}`;

                      return (
                        <div
                          key={segment.id}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <label
                            htmlFor={inputId}
                            className="font-medium text-stone-700"
                          >
                            {hasManySegments
                              ? `${segment.label} 실제 거리`
                              : "실제 거리"}
                          </label>
                          <span className="inline-flex items-center gap-1">
                            <input
                              // 저장 값이 바뀌면 칸을 새로 만들어 그 값을 보여 줍니다.
                              key={`${segment.id}:${km}`}
                              id={inputId}
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step={0.1}
                              defaultValue={km}
                              onBlur={(event) =>
                                saveActual(segment, event.currentTarget)
                              }
                              onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                  event.currentTarget.blur();
                                }
                              }}
                              className="w-20 rounded-md border border-stone-300 bg-white px-2 py-1 text-right font-semibold text-stone-800 focus:border-teal-500 focus:ring-2 focus:ring-teal-200 focus:outline-none"
                            />
                            <span className="text-stone-600">k</span>
                          </span>
                          <span
                            className={`text-xs ${
                              diff > 0
                                ? "text-teal-700"
                                : diff < 0
                                  ? "text-amber-700"
                                  : "text-stone-400"
                            }`}
                          >
                            계획 {formatKm(segment.km)}
                            {diff !== 0 &&
                              ` · ${diff > 0 ? "+" : ""}${formatKm(diff)}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {/* 주간 마일리지: 완료한 구간의 실제 거리만큼 막대가 차오릅니다. */}
      <div className="mt-8 rounded-xl border border-teal-200 bg-white p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="font-semibold whitespace-nowrap text-stone-800">
            주간 마일리지
          </span>
          <span className="text-xl font-semibold whitespace-nowrap text-stone-600">
            목표 {formatKm(plannedKm)}
          </span>
        </div>
        <p className="mt-1 text-3xl font-bold tracking-tight text-teal-700">
          {formatKm(doneKm)}
        </p>
        <div
          className="mt-3 h-3 overflow-hidden rounded-full bg-stone-100"
          role="progressbar"
          aria-label="주간 마일리지"
          aria-valuemin={0}
          aria-valuemax={plannedKm}
          aria-valuenow={doneKm}
        >
          <div
            className="h-full rounded-full bg-teal-500 transition-all duration-500"
            style={{ width: `${mileagePercent}%` }}
          />
        </div>
        <p className="mt-2 text-sm text-stone-500">
          {diffKm > 0
            ? `계획보다 ${formatKm(diffKm)} 더 달렸어요.`
            : diffKm === 0 && plannedKm > 0
              ? "이번 주 계획한 거리를 모두 달렸어요."
              : `남은 거리 ${formatKm(-diffKm)}`}
        </p>
      </div>
    </>
  );
}
