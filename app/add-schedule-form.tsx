"use client";

// 훈련 일정을 적는 칸입니다.
// - AddScheduleForm: "+ 일정 추가" 버튼. 누르면 빈 칸이 열립니다.
// - ScheduleForm: 실제 입력 칸.
//   initial을 넘기면 그 일정을 "수정"하고, template을 넘기면 그 내용을 베껴 "새 일정"을 만듭니다.
//   새 일정은 "매주 반복"을 고르면 같은 요일로 여러 주치를 한 번에 만듭니다.

import { useState } from "react";
import type { Activity } from "@/data/sample-activities";

// 입력 중인 구간 한 줄. id가 있으면 원래 있던 구간이라 체크 기록이 그대로 이어집니다.
type SegmentDraft = { id?: string; label: string; km: string; gain: string };

const emptySegment = (): SegmentDraft => ({ label: "", km: "", gain: "" });

// "2026-12-10"에서 days일 뒤 날짜. 예: (…, 7) → "2026-12-17"
export function addDays(date: string, days: number) {
  const [y, m, d] = date.split("-").map(Number);
  const moved = new Date(Date.UTC(y, m - 1, d + days));
  return moved.toISOString().slice(0, 10);
}

const REPEAT_CHOICES = [1, 2, 3, 4, 6, 8]; // 매주 반복: 몇 주치를 만들지

export function ScheduleForm({
  initial,
  template,
  heading,
  onSave,
  onCancel,
  className = "",
}: {
  initial?: Activity; // 고칠 일정
  template?: Activity; // 베낄 일정 (복사)
  heading: string;
  onSave: (activities: Activity[]) => void; // 수정이면 1건, 새 일정이면 반복한 만큼
  onCancel: () => void;
  className?: string;
}) {
  const source = initial ?? template;
  // 복사는 원래 날짜의 일주일 뒤로 미리 채워 둡니다.
  const [date, setDate] = useState(
    initial?.date ?? (template ? addDays(template.date, 7) : ""),
  );
  const [category, setCategory] = useState(source?.category ?? "");
  const [title, setTitle] = useState(source?.title ?? "");
  const [memo, setMemo] = useState(source?.memo ?? "");
  const [segments, setSegments] = useState<SegmentDraft[]>(() =>
    source
      ? source.segments.map((segment) => ({
          // 수정일 때만 원래 구간 번호를 지킵니다. 복사는 새 번호를 받아요.
          id: initial ? segment.id : undefined,
          label: segment.label,
          km: String(segment.km),
          gain: segment.gain === undefined ? "" : String(segment.gain),
        }))
      : [emptySegment()],
  );
  const [repeatWeeks, setRepeatWeeks] = useState(1);
  const [error, setError] = useState("");

  function updateSegment(index: number, change: Partial<SegmentDraft>) {
    setSegments((list) =>
      list.map((segment, i) => (i === index ? { ...segment, ...change } : segment)),
    );
    setError("");
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // 빈칸 검사
    if (!date) return setError("날짜를 골라 주세요.");
    if (!title.trim()) return setError("훈련 내용을 적어 주세요.");
    const kmList = segments.map((segment) => Number(segment.km));
    if (
      segments.some(
        (segment, i) =>
          segment.km.trim() === "" || !Number.isFinite(kmList[i]) || kmList[i] < 0,
      )
    ) {
      return setError("구간마다 거리(km)를 0 이상의 숫자로 적어 주세요.");
    }
    // 상승고도는 비워 둬도 되지만, 적었다면 0 이상의 숫자여야 합니다.
    const gainList = segments.map((segment) =>
      segment.gain.trim() === "" ? undefined : Number(segment.gain),
    );
    if (gainList.some((gain) => gain !== undefined && (!Number.isFinite(gain) || gain < 0))) {
      return setError("상승고도(m)는 비워 두거나 0 이상의 숫자로 적어 주세요.");
    }

    // 일정 한 건을 만듭니다. 새 일정은 c-로 시작하는 번호를 새로 받고, 수정이면 원래 번호를 그대로 씁니다.
    const stamp = Date.now();
    const build = (id: string, onDate: string): Activity => ({
      id,
      date: onDate,
      category: category.trim(),
      title: title.trim(),
      memo: memo.trim(),
      segments: segments.map((segment, i) => {
        const gain = gainList[i];
        return {
          // 원래 있던 구간은 번호를 지켜야 완료·DNS 체크가 사라지지 않습니다.
          id: segment.id ?? (initial ? `${id}-${stamp.toString(36)}-${i + 1}` : `${id}-${i + 1}`),
          label:
            segment.label.trim() ||
            (segments.length > 1 ? `구간 ${i + 1}` : title.trim()),
          km: Math.round(kmList[i] * 10) / 10,
          ...(gain === undefined ? {} : { gain: Math.round(gain) }),
        };
      }),
    });

    if (initial) {
      onSave([build(initial.id, date)]);
      return;
    }
    // 매주 반복: 같은 요일로 7일씩 띄워 여러 건을 만듭니다.
    onSave(
      Array.from({ length: repeatWeeks }, (_, week) =>
        build(`c-${stamp}-${week + 1}`, addDays(date, week * 7)),
      ),
    );
  }

  const inputClass =
    "w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-stone-800 placeholder:text-stone-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-200 focus:outline-none";

  return (
    <form
      onSubmit={handleSubmit}
      className={`space-y-3 rounded-xl border border-teal-300 bg-white p-4 text-sm ${className}`}
    >
      <p className="text-base font-semibold text-stone-800">{heading}</p>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="font-medium text-stone-700">날짜</span>
          <input
            type="date"
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              setError("");
            }}
            className={`mt-1 ${inputClass}`}
          />
        </label>
        <label className="block">
          <span className="font-medium text-stone-700">분류 (선택)</span>
          <input
            type="text"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="예: 30k, 업힐"
            maxLength={20}
            className={`mt-1 ${inputClass}`}
          />
        </label>
      </div>

      <label className="block">
        <span className="font-medium text-stone-700">훈련 내용</span>
        <textarea
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            setError("");
          }}
          rows={2}
          maxLength={100}
          placeholder={"예: 명봉산 2회전(22k)\n+로드(8k)"}
          className={`mt-1 ${inputClass}`}
        />
        <span className="text-xs text-stone-500">
          Enter로 줄을 바꾸면 카드에서도 두 줄로 보여요.
        </span>
      </label>

      <fieldset>
        <legend className="font-medium text-stone-700">
          구간 · 거리(k) · 상승고도(m, 선택)
        </legend>
        <div className="mt-1 space-y-2">
          {segments.map((segment, index) => (
            <div key={segment.id ?? `new-${index}`} className="flex items-center gap-2">
              <input
                type="text"
                value={segment.label}
                onChange={(event) =>
                  updateSegment(index, { label: event.target.value })
                }
                placeholder={segments.length > 1 ? `구간 ${index + 1} 이름` : "구간 이름 (선택)"}
                aria-label={`구간 ${index + 1} 이름`}
                maxLength={20}
                className={`min-w-0 flex-1 ${inputClass}`}
              />
              <span className="inline-flex shrink-0 items-center gap-1">
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={0.1}
                  value={segment.km}
                  onChange={(event) =>
                    updateSegment(index, { km: event.target.value })
                  }
                  placeholder="0"
                  aria-label={`구간 ${index + 1} 거리 (km)`}
                  className={`w-16 text-right ${inputClass}`}
                />
                <span className="text-stone-600">k</span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={10}
                  value={segment.gain}
                  onChange={(event) =>
                    updateSegment(index, { gain: event.target.value })
                  }
                  placeholder="↑"
                  aria-label={`구간 ${index + 1} 상승고도 (m)`}
                  className={`w-18 text-right ${inputClass}`}
                />
                <span className="text-stone-600">m</span>
              </span>
              {segments.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setSegments((list) => list.filter((_, i) => i !== index))
                  }
                  aria-label={`구간 ${index + 1} 빼기`}
                  className="shrink-0 rounded-md px-1.5 py-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setSegments((list) => [...list, emptySegment()])}
          className="mt-2 text-sm font-medium text-teal-700 hover:underline"
        >
          + 구간 더하기
        </button>
      </fieldset>

      <label className="block">
        <span className="font-medium text-stone-700">메모 (선택)</span>
        <input
          type="text"
          value={memo}
          onChange={(event) => setMemo(event.target.value)}
          maxLength={100}
          className={`mt-1 ${inputClass}`}
        />
      </label>

      {/* 매주 반복: 새 일정을 만들 때만 고를 수 있어요. */}
      {!initial && (
        <label className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-stone-700">반복</span>
          <select
            value={repeatWeeks}
            onChange={(event) => setRepeatWeeks(Number(event.target.value))}
            className="rounded-md border border-stone-300 bg-white px-2 py-1.5 text-stone-800 focus:border-teal-500 focus:ring-2 focus:ring-teal-200 focus:outline-none"
          >
            {REPEAT_CHOICES.map((weeks) => (
              <option key={weeks} value={weeks}>
                {weeks === 1 ? "한 번만" : `매주 · ${weeks}주 동안`}
              </option>
            ))}
          </select>
          {repeatWeeks > 1 && date && (
            <span className="text-xs text-stone-500">
              {date.slice(5).replace("-", "/")} ~{" "}
              {addDays(date, (repeatWeeks - 1) * 7).slice(5).replace("-", "/")} 같은
              요일에 {repeatWeeks}건이 생겨요.
            </span>
          )}
        </label>
      )}

      {error && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-stone-300 bg-white px-4 py-1.5 font-medium text-stone-600 hover:bg-stone-50"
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

export function AddScheduleForm({
  onAdd,
}: {
  onAdd: (activities: Activity[]) => void;
}) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-teal-300 bg-white/70 py-3 font-semibold text-teal-700 transition hover:border-teal-500 hover:bg-white"
      >
        <span aria-hidden="true" className="text-lg">
          +
        </span>
        일정 추가
      </button>
    );
  }

  return (
    <ScheduleForm
      heading="새 일정 추가"
      className="mt-8"
      onSave={(activities) => {
        onAdd(activities);
        setOpen(false);
      }}
      onCancel={() => setOpen(false)}
    />
  );
}
