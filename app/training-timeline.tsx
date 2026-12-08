"use client";

// 훈련 타임라인입니다. 구간마다 "완료"와 "DNS"(Did Not Start, 못 함) 체크 칸이 있고,
// 완료한 구간은 실제로 달린 거리를 고쳐 적을 수 있습니다.
// 체크와 실제 거리는 이 브라우저의 저장소(localStorage)에 남아서 새로 고침해도 그대로입니다.

import { Fragment, useState, useSyncExternalStore } from "react";
import type { Activity, Segment } from "@/data/sample-activities";
import { AddScheduleForm, ScheduleForm } from "./add-schedule-form";

type TimelineItem = Activity & {
  dateLabel: string; // 화면에 보여 줄 날짜 (예: 12월 5일 (토))
};

// "2026-12-05" 같은 날짜를 "12월 5일 (토)" 모양으로 바꿉니다.
function formatDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

// "2026-12" 같은 달을 delta만큼 앞뒤로 옮깁니다. 예: ("2026-12", 1) → "2027-01"
function shiftMonth(month: string, delta: number) {
  const [year, monthNumber] = month.split("-").map(Number);
  const moved = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
  return `${moved.getUTCFullYear()}-${String(moved.getUTCMonth() + 1).padStart(2, "0")}`;
}

// "2026-12"를 "2026년 12월"로 보여 줍니다.
function formatMonth(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  return `${year}년 ${monthNumber}월`;
}

// 이 컴퓨터 시계로 본 오늘. 예: "2026-12-08"
export function localDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

// 1분마다 오늘 날짜를 다시 봅니다. 자정을 넘기면 "오늘" 표시가 따라 움직입니다.
export function subscribeClock(onChange: () => void) {
  const timer = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(timer);
}

// 브라우저 저장소에서 쓰는 이름
const DONE_KEY = "training-done"; // 완료한 구간 번호 목록. 예: ["3-trail","1"]
const DNS_KEY = "training-dns"; // DNS로 표시한 구간 번호 목록. 예: ["2"]
const ACTUAL_KEY = "training-actual-km"; // 실제 달린 거리. 예: {"3-trail":24}
const REASON_KEY = "training-dns-reason"; // DNS 이유. 예: {"2":{"kind":"cant","note":"비"}}
const CUSTOM_KEY = "training-custom-schedules"; // 직접 추가한 일정 + 고친 예시 일정 목록
const HIDDEN_KEY = "training-hidden-samples"; // 지운 예시 일정 번호 목록. 예: ["2"]
const ACTUAL_GAIN_KEY = "training-actual-gain"; // 실제 오른 상승고도(m). 예: {"3-trail":850}
const GAIN_GOAL_KEY = "training-gain-goal"; // 달마다 직접 정한 상승고도 목표(m). 예: {"2026-12":3000}
export const RACE_KEY = "training-race"; // 목표 대회 목록. 예: [{"id":"r-1","name":"○○ 트레일","date":"2027-03-01"}]

// 백업 파일에 담을 저장소 이름 전부
export const BACKUP_KEYS = [
  DONE_KEY,
  DNS_KEY,
  ACTUAL_KEY,
  ACTUAL_GAIN_KEY,
  GAIN_GOAL_KEY,
  RACE_KEY,
  REASON_KEY,
  CUSTOM_KEY,
  HIDDEN_KEY,
];

// DNS 이유의 종류: 사정이 있어 "못 함" / 스스로 "안 함"
type DnsKind = "cant" | "skip";
type DnsReason = { kind?: DnsKind; note: string };
const DNS_KIND_LABEL: Record<DnsKind, string> = {
  cant: "못 함",
  skip: "안 함",
};
// 같은 창 안에서 저장 값이 바뀌었음을 알리는 신호 이름
export const CHANGE_EVENT = "training-done-change";

// 저장된 값이 바뀌면 화면을 다시 그리도록 알림을 받습니다.
export function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange); // 다른 탭에서 바꿨을 때
  window.addEventListener(CHANGE_EVENT, onChange); // 이 탭에서 바꿨을 때
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

// 저장소에서 글자를 그대로 읽습니다. 없거나 못 읽으면 기본값을 돌려줍니다.
export function readStorage(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

// 저장소에 쓰고, 화면에 "바뀌었어요"라고 알립니다.
export function writeStorage(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장소를 쓸 수 없는 브라우저면 조용히 넘어갑니다.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

// 이 탭에서만 쓰는 임시 저장소(sessionStorage) 읽기·쓰기. 창을 닫으면 사라집니다.
const PICKED_MONTH_KEY = "training-picked-month"; // 보고 있던 달. 예: "2026-11"

function readSession(key: string) {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeSession(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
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

// 글자를 {구간 번호: DNS 이유} 모양으로 바꿉니다. 이상한 값은 버립니다.
function toReasonMap(saved: string): Record<string, DnsReason> {
  try {
    const value: unknown = JSON.parse(saved);
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const result: Record<string, DnsReason> = {};
    for (const [id, raw] of Object.entries(value)) {
      if (!raw || typeof raw !== "object") continue;
      const { kind, note } = raw as { kind?: unknown; note?: unknown };
      result[id] = {
        kind: kind === "cant" || kind === "skip" ? kind : undefined,
        note: typeof note === "string" ? note : "",
      };
    }
    return result;
  } catch {
    return {};
  }
}

// 글자를 일정 목록으로 바꿉니다. 모양이 이상한 일정은 버립니다.
function toActivityList(saved: string): Activity[] {
  try {
    const value: unknown = JSON.parse(saved);
    if (!Array.isArray(value)) return [];
    return value.filter((raw): raw is Activity => {
      if (!raw || typeof raw !== "object") return false;
      const a = raw as Record<string, unknown>;
      return (
        typeof a.id === "string" &&
        typeof a.title === "string" &&
        typeof a.date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(a.date) &&
        typeof a.category === "string" &&
        typeof a.memo === "string" &&
        Array.isArray(a.segments) &&
        a.segments.length > 0 &&
        a.segments.every(
          (s: unknown) =>
            !!s &&
            typeof s === "object" &&
            typeof (s as Segment).id === "string" &&
            typeof (s as Segment).label === "string" &&
            typeof (s as Segment).km === "number" &&
            ((s as Segment).gain === undefined ||
              typeof (s as Segment).gain === "number"),
        )
      );
    });
  } catch {
    return [];
  }
}

// 거리를 "22k", "7.5k"처럼 보여 줍니다.
function formatKm(km: number) {
  return `${Math.round(km * 10) / 10}k`;
}

// 상승고도를 "1,200m"처럼 보여 줍니다.
function formatM(m: number) {
  return `${Math.round(m).toLocaleString("ko-KR")}m`;
}

// 한 주(월~일)의 합계. 달의 앞뒤로 걸친 주는 이 달에 속한 날만 셉니다.
type WeekTotal = {
  label: string; // 예: 2주
  from: string; // 예: 2026-12-07
  to: string; // 예: 2026-12-13
  km: number; // 그 주에 뛴 거리
  gain: number; // 그 주에 오른 높이(m)
};

// 이번 주 칸 색 (Tailwind는 클래스 이름이 코드에 통째로 있어야 해서 미리 적어 둡니다)
const WEEK_TONE = {
  teal: "border-teal-400 bg-teal-50",
  orange: "border-orange-400 bg-orange-50",
};

// 주별 합계 한 줄: 「1주 30k · 2주 30k …」. 이번 주 칸은 테두리 색이 진해요.
function WeekTotalsRow({
  weeks,
  today,
  valueOf,
  format,
  tone,
}: {
  weeks: WeekTotal[];
  today: string;
  valueOf: (week: WeekTotal) => number;
  format: (value: number) => string;
  tone: keyof typeof WEEK_TONE;
}) {
  return (
    <div className="mt-4">
      <p className="text-xs font-medium text-stone-500">주별 합계 (월~일)</p>
      <ol className="mt-1.5 flex gap-1.5">
        {weeks.map((week) => {
          const value = valueOf(week);
          const thisWeek = !!today && today >= week.from && today <= week.to;
          const range = `${Number(week.from.slice(5, 7))}/${Number(week.from.slice(8))}~${Number(week.to.slice(8))}`;
          return (
            <li
              key={week.from}
              title={`${range} · ${format(value)}`}
              className={`min-w-0 flex-1 rounded-lg border px-1 py-1.5 text-center ${
                thisWeek ? WEEK_TONE[tone] : "border-stone-200 bg-stone-50"
              }`}
            >
              <span className="block text-[11px] text-stone-500">
                {week.label}
                <span className="sr-only"> ({range})</span>
              </span>
              <span
                className={`block truncate text-sm font-semibold tabular-nums ${value > 0 ? "text-stone-800" : "text-stone-300"}`}
              >
                {format(value)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// 「그래프로 보기 / 그래프 접기」 버튼
function ChartToggle({
  open,
  onToggle,
  controls,
  label,
}: {
  open: boolean;
  onToggle: () => void;
  controls: string; // 펼쳐지는 부분의 id
  label: string; // 예: 월별
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controls}
      className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 py-2 text-sm font-medium text-stone-600 transition hover:border-teal-300 hover:bg-white hover:text-teal-700"
    >
      <span aria-hidden="true">📊</span>
      {open ? `${label} 그래프 접기` : `${label} 그래프로 보기`}
      <span
        aria-hidden="true"
        className={`text-xs transition-transform ${open ? "rotate-180" : ""}`}
      >
        ▼
      </span>
    </button>
  );
}

export function TrainingTimeline({ activities }: { activities: Activity[] }) {
  // 서버에서 화면을 미리 만들 때는 저장소가 없으므로 "아무것도 안 함"으로 시작합니다.
  const savedCustom = useSyncExternalStore(
    subscribe,
    () => readStorage(CUSTOM_KEY, "[]"),
    () => "[]",
  );
  const customActivities = toActivityList(savedCustom);
  const savedHidden = useSyncExternalStore(
    subscribe,
    () => readStorage(HIDDEN_KEY, "[]"),
    () => "[]",
  );
  const hiddenIds = toIdList(savedHidden);
  const sampleIds = activities.map((activity) => activity.id);
  const hiddenSampleCount = hiddenIds.filter((id) => sampleIds.includes(id)).length;

  // 예시 일정 + 직접 추가한 일정을 날짜 순서로 합칩니다.
  // 고친 예시 일정은 저장소에 같은 번호로 들어 있어서, 원래 것 대신 그것을 씁니다.
  const customIds = customActivities.map((activity) => activity.id);
  const items: TimelineItem[] = [
    ...activities.filter((activity) => !customIds.includes(activity.id)),
    ...customActivities,
  ]
    .filter((activity) => !hiddenIds.includes(activity.id))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((activity) => ({ ...activity, dateLabel: formatDate(activity.date) }));

  // 오늘 날짜. 서버는 오늘을 모르니 그때는 빈 값입니다.
  const today = useSyncExternalStore(subscribeClock, localDate, () => "");
  const todayMonth = today.slice(0, 7);

  // 보고 있는 달. 처음에는 이번 달을 보여 줍니다.
  // 서버에서는 오늘을 모르니 첫 일정의 달로 대신합니다.
  // 고른 달은 이 탭의 임시 저장소(sessionStorage)에 둡니다.
  // 새로고침해도 그 달에 머물고, 창을 닫았다가 새로 열면 이번 달로 돌아옵니다.
  const savedPickedMonth = useSyncExternalStore(
    subscribe,
    () => readSession(PICKED_MONTH_KEY),
    () => "",
  );
  const pickedMonth = /^\d{4}-\d{2}$/.test(savedPickedMonth)
    ? savedPickedMonth
    : null;
  const setPickedMonth = (m: string) => writeSession(PICKED_MONTH_KEY, m);
  const month =
    pickedMonth ?? (todayMonth || items[0]?.date.slice(0, 7) || "2026-12");
  // 고른 달의 일정만 남깁니다.
  const monthItems = items.filter((item) => item.date.startsWith(`${month}-`));
  // "오늘" 선을 넣을 자리: 오늘이거나 오늘 뒤인 첫 일정 바로 앞 (없으면 맨 끝)
  const todayIndex =
    today && today.startsWith(`${month}-`)
      ? (() => {
          const index = monthItems.findIndex((item) => item.date >= today);
          return index === -1 ? monthItems.length : index;
        })()
      : -1;

  // 지금 고치고 있는 일정 번호 (없으면 null)
  const [editingId, setEditingId] = useState<string | null>(null);
  // 지금 복사하고 있는 일정 번호 (없으면 null)
  const [copyingId, setCopyingId] = useState<string | null>(null);
  // 월별 그래프를 펼쳐 볼지 (처음에는 접어 둡니다)
  const [showKmChart, setShowKmChart] = useState(false);
  const [showGainChart, setShowGainChart] = useState(false);

  // 새 일정(반복이면 여러 건)을 저장합니다.
  function addSchedules(added: Activity[]) {
    if (added.length === 0) return;
    writeStorage(CUSTOM_KEY, [...customActivities, ...added]);
    setCopyingId(null);
    setPickedMonth(added[0].date.slice(0, 7)); // 추가한 일정이 있는 달로 넘어갑니다.
  }

  // 고친 일정을 저장합니다. 예시 일정도 같은 번호로 저장소에 넣어 원래 것을 대신합니다.
  function updateSchedule([activity]: Activity[]) {
    writeStorage(CUSTOM_KEY, [
      ...customActivities.filter((saved) => saved.id !== activity.id),
      activity,
    ]);
    setEditingId(null);
    setPickedMonth(activity.date.slice(0, 7)); // 날짜를 다른 달로 옮겼으면 그 달로 넘어갑니다.
  }

  function removeSchedule(id: string) {
    writeStorage(
      CUSTOM_KEY,
      customActivities.filter((activity) => activity.id !== id),
    );
    // 예시 일정은 코드에 들어 있어서, "지운 목록"에 적어 두고 안 보이게 합니다.
    if (sampleIds.includes(id) && !hiddenIds.includes(id)) {
      writeStorage(HIDDEN_KEY, [...hiddenIds, id]);
    }
  }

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
  const savedDns = useSyncExternalStore(
    subscribe,
    () => readStorage(DNS_KEY, "[]"),
    () => "[]",
  );
  const dnsIds = toIdList(savedDns);
  // 한 구간이 완료와 DNS에 동시에 있으면 DNS를 우선합니다.
  const doneIds = toIdList(savedDone).filter((id) => !dnsIds.includes(id));
  const actualKm = toKmMap(savedActual);
  const savedReason = useSyncExternalStore(
    subscribe,
    () => readStorage(REASON_KEY, "{}"),
    () => "{}",
  );
  const reasons = toReasonMap(savedReason);
  const reasonOf = (id: string): DnsReason => reasons[id] ?? { note: "" };

  const savedActualGain = useSyncExternalStore(
    subscribe,
    () => readStorage(ACTUAL_GAIN_KEY, "{}"),
    () => "{}",
  );
  const actualGain = toKmMap(savedActualGain); // 모양이 같아서 같은 함수로 읽습니다.
  const savedGainGoal = useSyncExternalStore(
    subscribe,
    () => readStorage(GAIN_GOAL_KEY, "{}"),
    () => "{}",
  );
  const gainGoals = toKmMap(savedGainGoal);

  // 구간의 실제 거리: 고쳐 적은 값이 있으면 그것, 없으면 계획 거리
  const kmOf = (segment: Segment) => actualKm[segment.id] ?? segment.km;
  // 구간의 실제 상승고도: 고쳐 적은 값 → 계획 상승고도 → 0
  const gainOf = (segment: Segment) =>
    actualGain[segment.id] ?? segment.gain ?? 0;

  // 날짜가 지났는데 완료도 DNS도 안 누른 구간이 있으면 "체크 필요"
  const needsCheck = (item: TimelineItem) =>
    !!today &&
    item.date < today &&
    item.segments.some(
      (segment) => !doneIds.includes(segment.id) && !dnsIds.includes(segment.id),
    );

  // 훈련 한 건은 구간을 모두 체크해야 "완료"입니다.
  const isItemDone = (item: TimelineItem) =>
    item.segments.every((segment) => doneIds.includes(segment.id));
  // 구간 중 하나라도 DNS면 그 훈련은 "DNS"로 봅니다.
  const isItemDns = (item: TimelineItem) =>
    item.segments.some((segment) => dnsIds.includes(segment.id));
  const doneCount = monthItems.filter(isItemDone).length;
  const dnsCount = monthItems.filter(isItemDns).length;
  const percent = monthItems.length
    ? Math.round((doneCount / monthItems.length) * 100)
    : 0;

  // 월간 마일리지: 고른 달의 계획 거리 합계(목표)와 완료한 구간의 실제 거리 합계
  const allSegments = monthItems.flatMap((item) => item.segments);
  const plannedKm = allSegments.reduce((sum, segment) => sum + segment.km, 0);
  const doneKm = allSegments
    .filter((segment) => doneIds.includes(segment.id))
    .reduce((sum, segment) => sum + kmOf(segment), 0);
  const mileagePercent = plannedKm
    ? Math.min(100, Math.round((doneKm / plannedKm) * 100))
    : 0;
  const diffKm = Math.round((doneKm - plannedKm) * 10) / 10;

  // 누적 상승고도의 목표: 그 달에 직접 정한 목표가 있으면 그것,
  // 없으면 그 달 일정에 적은 계획 상승고도 합계
  const segmentGainSum = (m: string) =>
    items
      .filter((item) => item.date.startsWith(`${m}-`))
      .flatMap((item) => item.segments)
      .reduce((sum, segment) => sum + (segment.gain ?? 0), 0);
  const planOf = (m: string) => gainGoals[m] ?? segmentGainSum(m);
  const hasOwnGoal = gainGoals[month] !== undefined;
  const plannedGain = planOf(month);
  const doneGain = allSegments
    .filter((segment) => doneIds.includes(segment.id))
    .reduce((sum, segment) => sum + gainOf(segment), 0);
  const diffGain = Math.round(doneGain - plannedGain);

  // 주별 합계: 고른 달을 월요일~일요일로 나눠 주마다 뛴 거리와 오른 높이를 셉니다.
  // 달의 앞뒤로 걸친 주는 이 달에 속한 날만 셉니다.
  const weekTotals: WeekTotal[] = (() => {
    const [y, mo] = month.split("-").map(Number);
    const first = Date.UTC(y, mo - 1, 1);
    const last = Date.UTC(y, mo, 0); // 이 달의 마지막 날
    const dayMs = 86_400_000;
    const mondayOffset = (new Date(first).getUTCDay() + 6) % 7; // 1일이 월요일에서 며칠 지났나
    const toDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);
    const weeks: WeekTotal[] = [];
    for (let start = first - mondayOffset * dayMs; start <= last; start += 7 * dayMs) {
      const from = toDate(Math.max(start, first));
      const to = toDate(Math.min(start + 6 * dayMs, last));
      const doneSegments = monthItems
        .filter((item) => item.date >= from && item.date <= to)
        .flatMap((item) => item.segments)
        .filter((segment) => doneIds.includes(segment.id));
      weeks.push({
        label: `${weeks.length + 1}주`,
        from,
        to,
        km: doneSegments.reduce((sum, segment) => sum + kmOf(segment), 0),
        gain: doneSegments.reduce((sum, segment) => sum + gainOf(segment), 0),
      });
    }
    return weeks;
  })();

  // 월별 뛴 거리 그래프: 고른 달까지 최근 6달 동안 완료한 구간의 실제 거리
  // (첫 달의 "전달 대비"를 내려고 한 달 더 계산합니다.)
  const kmByMonth = Array.from({ length: 7 }, (_, i) => {
    const m = shiftMonth(month, i - 6);
    const km = items
      .filter((item) => item.date.startsWith(`${m}-`))
      .flatMap((item) => item.segments)
      .filter((segment) => doneIds.includes(segment.id))
      .reduce((sum, segment) => sum + kmOf(segment), 0);
    return { month: m, km: Math.round(km * 10) / 10 };
  });
  const kmChartMonths = kmByMonth.slice(1).map((stat, i) => ({
    ...stat,
    change: Math.round((stat.km - kmByMonth[i].km) * 10) / 10, // 전달보다 얼마나 더(덜) 뛰었나
  }));
  const maxMonthKm = Math.max(0, ...kmChartMonths.map((s) => s.km));
  const kmStep = maxMonthKm <= 50 ? 10 : maxMonthKm <= 200 ? 50 : 100;
  const kmScaleMax = Math.max(kmStep, Math.ceil(maxMonthKm / kmStep) * kmStep);

  // 월별 비교 그래프: 고른 달까지 최근 6달의 계획·실제 상승고도
  // (첫 달의 "전달 대비"를 내려고 한 달 더 계산합니다.)
  const gainByMonth = Array.from({ length: 7 }, (_, i) => {
    const m = shiftMonth(month, i - 6);
    const segments = items
      .filter((item) => item.date.startsWith(`${m}-`))
      .flatMap((item) => item.segments);
    return {
      month: m,
      planned: planOf(m),
      done: segments
        .filter((segment) => doneIds.includes(segment.id))
        .reduce((sum, segment) => sum + gainOf(segment), 0),
    };
  });
  const chartMonths = gainByMonth.slice(1).map((stat, i) => ({
    ...stat,
    change: stat.done - gainByMonth[i].done, // 전달보다 얼마나 더(덜) 올랐나
  }));
  // 그래프 세로 눈금의 맨 위 값: 가장 큰 값을 보기 좋은 숫자로 올림
  const maxGain = Math.max(0, ...chartMonths.flatMap((s) => [s.planned, s.done]));
  const gainStep = maxGain <= 500 ? 100 : maxGain <= 2000 ? 500 : 1000;
  const scaleMax = Math.max(gainStep, Math.ceil(maxGain / gainStep) * gainStep);

  // 완료를 누르면 DNS는 풀리고, DNS를 누르면 완료가 풀립니다. 둘 중 하나만 고를 수 있어요.
  function toggleDone(id: string) {
    if (doneIds.includes(id)) {
      writeStorage(DONE_KEY, doneIds.filter((doneId) => doneId !== id));
    } else {
      writeStorage(DNS_KEY, dnsIds.filter((dnsId) => dnsId !== id));
      writeStorage(DONE_KEY, [...doneIds, id]);
    }
  }

  function toggleDns(id: string) {
    if (dnsIds.includes(id)) {
      writeStorage(DNS_KEY, dnsIds.filter((dnsId) => dnsId !== id));
    } else {
      writeStorage(DONE_KEY, doneIds.filter((doneId) => doneId !== id));
      writeStorage(DNS_KEY, [...dnsIds, id]);
    }
  }

  // DNS 이유(못 함/안 함)와 메모를 저장합니다.
  function saveReason(id: string, change: Partial<DnsReason>) {
    writeStorage(REASON_KEY, {
      ...reasons,
      [id]: { ...reasonOf(id), ...change },
    });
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

  // 실제 상승고도 칸에서 빠져나올 때 저장합니다.
  function saveActualGain(segment: Segment, input: HTMLInputElement) {
    const m = Number(input.value);
    if (input.value.trim() === "" || !Number.isFinite(m) || m < 0) {
      input.value = String(gainOf(segment)); // 잘못 적으면 원래 값으로 되돌립니다.
      return;
    }
    const next = { ...actualGain };
    if (Math.round(m) === (segment.gain ?? 0)) {
      delete next[segment.id]; // 계획과 같으면 따로 적어 둘 필요가 없습니다.
    } else {
      next[segment.id] = Math.round(m);
    }
    writeStorage(ACTUAL_GAIN_KEY, next);
  }

  // 이 달 상승고도 목표 칸에서 빠져나올 때 저장합니다. 비우면 일정 합계로 돌아갑니다.
  function saveGainGoal(input: HTMLInputElement) {
    const next = { ...gainGoals };
    const m = Number(input.value);
    if (input.value.trim() === "") {
      delete next[month];
    } else if (!Number.isFinite(m) || m < 0) {
      input.value = hasOwnGoal ? String(plannedGain) : ""; // 잘못 적으면 되돌립니다.
      return;
    } else {
      next[month] = Math.round(m);
    }
    writeStorage(GAIN_GOAL_KEY, next);
  }

  // 타임라인 사이에 들어가는 "오늘" 선
  const todayMarker = (
    <li aria-label="오늘" className="relative pb-8 pl-8">
      <span
        aria-hidden="true"
        className="absolute top-0.5 -left-[9px] h-4 w-4 rounded-full border-2 border-white bg-orange-500 ring-2 ring-orange-300"
      />
      <div className="flex items-center gap-2 text-sm font-bold text-orange-600">
        <span className="whitespace-nowrap">
          오늘 · {today ? formatDate(today) : ""}
        </span>
        <span aria-hidden="true" className="h-0.5 flex-1 rounded bg-orange-400" />
      </div>
    </li>
  );

  return (
    <>
      {/* 달 고르기: ◀ ▶로 지난달·다음 달을 봅니다. */}
      <div className="mt-6 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setPickedMonth(shiftMonth(month, -1))}
          aria-label="지난달"
          className="rounded-full border border-stone-300 bg-white px-3 py-1 text-stone-600 transition hover:border-teal-400 hover:text-teal-700"
        >
          ◀
        </button>
        <div className="text-center">
          <p className="text-xl font-bold text-stone-800" aria-live="polite">
            {formatMonth(month)}
          </p>
          {todayMonth && month !== todayMonth && (
            <button
              type="button"
              onClick={() => setPickedMonth(todayMonth)}
              className="text-xs font-medium text-teal-700 hover:underline"
            >
              이번 달로 돌아가기
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setPickedMonth(shiftMonth(month, 1))}
          aria-label="다음 달"
          className="rounded-full border border-stone-300 bg-white px-3 py-1 text-stone-600 transition hover:border-teal-400 hover:text-teal-700"
        >
          ▶
        </button>
      </div>

      {/* 진행 막대: 이 달에 몇 개를 했는지 한눈에 보여 줍니다. */}
      <div className="mt-4 rounded-xl border border-stone-200 bg-white p-4">
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-medium text-stone-700">실행한 훈련</span>
          <span className="text-right font-semibold text-teal-700">
            {monthItems.length}개 중 {doneCount}개 Done
            {dnsCount > 0 && (
              <span className="text-red-600"> · DNS {dnsCount}개</span>
            )}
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
      {monthItems.length === 0 && (
        <p className="mt-6 rounded-xl border border-dashed border-stone-300 bg-white/70 p-4 text-center text-sm text-stone-500">
          이 달에는 일정이 없어요. 아래 「+ 일정 추가」로 넣어 보세요.
        </p>
      )}
      <ol className="relative mt-6 ml-3 border-l-2 border-teal-200 empty:hidden">
        {monthItems.map((item, index) => {
          const done = isItemDone(item);
          const dns = isItemDns(item);
          const check = !done && !dns && needsCheck(item); // 지났는데 체크 안 함
          const isToday = item.date === today;
          const editing = editingId === item.id;
          const hasManySegments = item.segments.length > 1;
          const doneSegments = item.segments.filter((segment) =>
            doneIds.includes(segment.id),
          );
          // DNS 구간들의 이유 종류 (겹치면 하나만). 예: ["못 함"]
          const dnsKindLabels = [
            ...new Set(
              item.segments
                .filter((segment) => dnsIds.includes(segment.id))
                .map((segment) => reasonOf(segment.id).kind)
                .filter((kind): kind is DnsKind => kind !== undefined)
                .map((kind) => DNS_KIND_LABEL[kind]),
            ),
          ];

          return (
            <Fragment key={item.id}>
            {index === todayIndex && todayMarker}
            <li className="relative pb-8 pl-8 last:pb-0">
              {/* 점: 했으면 청록색 ✓, DNS면 빨간 ✕, 체크 필요면 주황 !, 아직이면 흰 바탕 */}
              <span
                aria-hidden="true"
                className={`absolute top-0.5 -left-[13px] flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs font-bold transition ${
                  dns
                    ? "border-red-500 bg-red-500 text-white"
                    : done
                      ? "border-teal-500 bg-teal-500 text-white"
                      : check
                        ? "border-amber-400 bg-amber-100 text-amber-700"
                        : "border-teal-300 bg-white text-transparent"
                }`}
              >
                {dns ? "✕" : check ? "!" : "✓"}
              </span>

              <div className="flex items-center gap-2">
                <time
                  dateTime={item.date}
                  className="text-sm font-semibold text-teal-700"
                >
                  {item.dateLabel}
                </time>
                {isToday && (
                  <span className="rounded-full bg-orange-500 px-2 py-0.5 text-xs font-bold text-white">
                    오늘
                  </span>
                )}
              </div>

              {editing ? (
                <ScheduleForm
                  initial={item}
                  heading="일정 수정"
                  className="mt-2"
                  onSave={updateSchedule}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
              <div
                className={`mt-2 rounded-xl border p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                  dns
                    ? "border-red-200 bg-red-50/70"
                    : done
                      ? "border-teal-300 bg-teal-50/60"
                      : check
                        ? "border-amber-300 bg-amber-50/80"
                        : "border-stone-200 bg-white"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  {item.category && (
                    <span className="inline-block rounded-md bg-teal-50 px-2 py-0.5 text-sm font-medium text-teal-800">
                      {item.category}
                    </span>
                  )}
                  {dns && (
                    <span className="inline-block rounded-md bg-red-100 px-2 py-0.5 text-sm font-bold text-red-700">
                      DNS
                      {dnsKindLabels.length > 0 &&
                        ` · ${dnsKindLabels.join(", ")}`}
                    </span>
                  )}
                  {check && (
                    <span className="inline-block rounded-md bg-amber-100 px-2 py-0.5 text-sm font-bold text-amber-800">
                      체크 필요
                    </span>
                  )}
                  <span className="ml-auto flex gap-1">
                    <button
                      type="button"
                      onClick={() => setCopyingId(item.id)}
                      className="rounded-md px-2 py-0.5 text-xs font-medium text-stone-500 hover:bg-stone-100 hover:text-teal-700"
                    >
                      복사
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(item.id)}
                      className="rounded-md px-2 py-0.5 text-xs font-medium text-stone-500 hover:bg-stone-100 hover:text-teal-700"
                    >
                      수정
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm("이 일정을 지울까요?")) {
                          removeSchedule(item.id);
                        }
                      }}
                      className="rounded-md px-2 py-0.5 text-xs font-medium text-stone-400 hover:bg-stone-100 hover:text-red-600"
                    >
                      삭제
                    </button>
                  </span>
                </div>

                <h3
                  className={`mt-2 font-semibold whitespace-pre-line ${
                    dns ? "text-stone-400 line-through" : done ? "text-stone-500" : ""
                  }`}
                >
                  {item.title}
                </h3>
                {item.memo && (
                  <p className="mt-1 text-stone-600">{item.memo}</p>
                )}

                {/* 체크 칸: 카드 맨 아래. 구간마다 [완료] [DNS] 한 쌍 */}
                <div className="mt-3 space-y-2">
                  {item.segments.map((segment) => {
                    const segmentDone = doneIds.includes(segment.id);
                    const segmentDns = dnsIds.includes(segment.id);
                    const reason = reasonOf(segment.id);

                    return (
                      <div key={segment.id}>
                      <div className="flex flex-wrap gap-2">
                        <label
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
                            onChange={() => toggleDone(segment.id)}
                          />
                          {hasManySegments
                            ? `${segment.label} ${formatKm(segment.km)}${segment.gain ? ` ↑${formatM(segment.gain)}` : ""} Done`
                            : `Done · ${formatKm(segment.km)}${segment.gain ? ` · ↑${formatM(segment.gain)}` : ""}`}
                        </label>
                        <label
                          className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1 text-sm font-bold transition select-none ${
                            segmentDns
                              ? "border-red-500 bg-red-500 text-white"
                              : "border-stone-300 bg-white text-stone-500 hover:border-red-400"
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-red-700"
                            checked={segmentDns}
                            onChange={() => toggleDns(segment.id)}
                            aria-label={`${segment.label} DNS`}
                          />
                          DNS
                        </label>
                      </div>

                      {/* DNS 이유: 못 한 건지 안 한 건지 고르고, 메모를 남길 수 있습니다. */}
                      {segmentDns && (
                        <fieldset className="mt-2 rounded-lg border border-red-200 bg-white/90 p-3 text-sm">
                          <legend className="px-1 font-medium text-red-700">
                            {hasManySegments
                              ? `${segment.label} DNS 이유`
                              : "DNS 이유"}
                          </legend>
                          <div className="flex flex-wrap gap-2">
                            {(Object.keys(DNS_KIND_LABEL) as DnsKind[]).map(
                              (kind) => {
                                const selected = reason.kind === kind;
                                return (
                                  <label
                                    key={kind}
                                    className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1 font-medium whitespace-nowrap transition select-none ${
                                      selected
                                        ? "border-red-500 bg-red-50 text-red-700"
                                        : "border-stone-300 bg-white text-stone-600 hover:border-red-300"
                                    }`}
                                  >
                                    <input
                                      type="radio"
                                      name={`dns-kind-${segment.id}`}
                                      className="h-4 w-4 accent-red-600"
                                      checked={selected}
                                      onChange={() =>
                                        saveReason(segment.id, { kind })
                                      }
                                    />
                                    {kind === "cant" ? "못 했어요" : "안 했어요"}
                                  </label>
                                );
                              },
                            )}
                          </div>
                          <p className="mt-1.5 text-xs text-stone-500">
                            못 했어요: 날씨·부상·일 같은 사정 · 안 했어요: 스스로
                            쉬기로 함
                          </p>
                          <input
                            // 저장 값이 바뀌면 칸을 새로 만들어 그 값을 보여 줍니다.
                            key={`${segment.id}:${reason.note}`}
                            type="text"
                            defaultValue={reason.note}
                            maxLength={100}
                            placeholder="메모 (선택) 예: 비가 와서, 무릎 통증"
                            aria-label={`${segment.label} DNS 메모`}
                            onBlur={(event) => {
                              const note = event.currentTarget.value.trim();
                              if (note !== reason.note) {
                                saveReason(segment.id, { note });
                              }
                            }}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.currentTarget.blur();
                              }
                            }}
                            className="mt-2 w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-stone-800 placeholder:text-stone-400 focus:border-red-400 focus:ring-2 focus:ring-red-100 focus:outline-none"
                          />
                        </fieldset>
                      )}
                      </div>
                    );
                  })}
                </div>

                {/* 실제 거리 · 상승고도: 완료한 구간만 보이고, 숫자를 고쳐 적을 수 있습니다. */}
                {doneSegments.length > 0 && (
                  <div className="mt-3 space-y-2 rounded-lg bg-white/80 p-3 text-sm">
                    {doneSegments.map((segment) => {
                      const km = kmOf(segment);
                      const diff = Math.round((km - segment.km) * 10) / 10;
                      const inputId = `actual-${segment.id}`;
                      const gain = gainOf(segment);
                      const gainDiff = Math.round(gain - (segment.gain ?? 0));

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
                          <span className="inline-flex items-center gap-1">
                            <span className="text-stone-500" aria-hidden="true">
                              ↑
                            </span>
                            <input
                              key={`${segment.id}:gain:${gain}`}
                              type="number"
                              inputMode="numeric"
                              min={0}
                              step={10}
                              defaultValue={gain}
                              aria-label={`${segment.label} 실제 상승고도 (m)`}
                              onBlur={(event) =>
                                saveActualGain(segment, event.currentTarget)
                              }
                              onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                  event.currentTarget.blur();
                                }
                              }}
                              className="w-20 rounded-md border border-stone-300 bg-white px-2 py-1 text-right font-semibold text-stone-800 focus:border-orange-400 focus:ring-2 focus:ring-orange-100 focus:outline-none"
                            />
                            <span className="text-stone-600">m</span>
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
                            {segment.gain ? ` · ↑${formatM(segment.gain)}` : ""}
                            {diff !== 0 &&
                              ` · ${diff > 0 ? "+" : ""}${formatKm(diff)}`}
                            {gainDiff !== 0 &&
                              ` · ↑${gainDiff > 0 ? "+" : "-"}${formatM(Math.abs(gainDiff))}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              )}

              {/* 복사: 이 일정을 베낀 새 일정 칸이 카드 아래에 열립니다. */}
              {copyingId === item.id && (
                <ScheduleForm
                  template={item}
                  heading="일정 복사"
                  className="mt-2"
                  onSave={addSchedules}
                  onCancel={() => setCopyingId(null)}
                />
              )}
            </li>
            </Fragment>
          );
        })}
        {monthItems.length > 0 && todayIndex === monthItems.length && todayMarker}
      </ol>

      {/* 지운 예시 일정이 있으면 되살리는 버튼 */}
      {hiddenSampleCount > 0 && (
        <button
          type="button"
          onClick={() => writeStorage(HIDDEN_KEY, [])}
          className="mt-6 text-sm font-medium text-stone-500 underline-offset-2 hover:text-teal-700 hover:underline"
        >
          ↺ 지운 예시 일정 {hiddenSampleCount}건 되살리기
        </button>
      )}

      {/* 일정 추가: 월간 마일리지 바로 위 */}
      <AddScheduleForm onAdd={addSchedules} />

      {/* 월간 마일리지: 완료한 구간의 실제 거리만큼 막대가 차오릅니다. */}
      <div className="mt-8 rounded-xl border border-teal-200 bg-white p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="font-semibold whitespace-nowrap text-stone-800">
            월간 마일리지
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
          aria-label="월간 마일리지"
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
              ? "이 달 계획한 거리를 모두 달렸어요."
              : `남은 거리 ${formatKm(-diffKm)}`}
        </p>

        {/* 주별 합계: 월~일 한 주마다 뛴 거리. 이번 주는 진하게 보여요. */}
        <WeekTotalsRow
          weeks={weekTotals}
          today={today}
          valueOf={(week) => week.km}
          format={formatKm}
          tone="teal"
        />

        {/* 월별 뛴 거리 그래프: 버튼을 누르면 펼쳐집니다. */}
        <ChartToggle
          open={showKmChart}
          onToggle={() => setShowKmChart((open) => !open)}
          controls="km-chart"
          label="월별"
        />
        {showKmChart && (
        <div id="km-chart">
        {/* 막대 = 그 달에 완료한 구간의 실제 거리 */}
        <p className="mt-4 text-sm font-medium text-stone-700">
          월별 뛴 거리 (최근 6달)
        </p>
        <div className="mt-3 pl-11">
          <div className="relative h-36">
            {/* 눈금선: 0, 가운데, 맨 위 */}
            {[0, 0.5, 1].map((fraction) => (
              <div
                key={fraction}
                aria-hidden="true"
                className={`absolute inset-x-0 border-t ${fraction === 0 ? "border-stone-300" : "border-stone-100"}`}
                style={{ bottom: `${fraction * 100}%` }}
              >
                <span className="absolute -left-11 w-10 -translate-y-1/2 pr-1 text-right text-[10px] text-stone-400 tabular-nums">
                  {formatKm(kmScaleMax * fraction)}
                </span>
              </div>
            ))}
            {/* 막대: 누르면 그 달로 넘어갑니다. 올려 두면 숫자가 보여요. */}
            <div className="absolute inset-0 flex items-end gap-2">
              {kmChartMonths.map((stat, i) => (
                <button
                  key={stat.month}
                  type="button"
                  onClick={() => setPickedMonth(stat.month)}
                  aria-label={`${formatMonth(stat.month)} 뛴 거리 ${formatKm(stat.km)}`}
                  className={`group relative flex h-full flex-1 items-end justify-center rounded-md transition hover:bg-teal-50 focus-visible:bg-teal-50 focus-visible:outline-none ${stat.month === month ? "bg-stone-100/70" : ""}`}
                >
                  {stat.km > 0 && (
                    <span
                      className="w-full max-w-7 rounded-t-[4px] bg-teal-600 transition-all duration-500"
                      style={{ height: `${(stat.km / kmScaleMax) * 100}%` }}
                    />
                  )}
                  {/* 말풍선 */}
                  <span
                    className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md bg-stone-800 px-2 py-1 text-left text-xs whitespace-nowrap text-white shadow-md group-hover:block group-focus-visible:block ${
                      i === 0
                        ? "left-0"
                        : i === kmChartMonths.length - 1
                          ? "right-0"
                          : "left-1/2 -translate-x-1/2"
                    }`}
                  >
                    <span className="block font-semibold">
                      {formatMonth(stat.month)}
                    </span>
                    뛴 거리 {formatKm(stat.km)}
                  </span>
                </button>
              ))}
            </div>
          </div>
          {/* 달 이름 */}
          <div className="mt-1 flex gap-2" aria-hidden="true">
            {kmChartMonths.map((stat) => (
              <span
                key={stat.month}
                className={`flex-1 text-center text-xs ${stat.month === month ? "font-bold text-stone-800" : "text-stone-500"}`}
              >
                {Number(stat.month.slice(5))}월
              </span>
            ))}
          </div>
        </div>

        {/* 표: 달마다 뛴 거리와 전달 대비 */}
        <table className="mt-4 w-full text-sm whitespace-nowrap [&_td+td]:pl-2 [&_th+th]:pl-2">
          <caption className="sr-only">월별 뛴 거리</caption>
          <thead>
            <tr className="text-xs text-stone-500">
              <th scope="col" className="py-1 pl-1 text-left font-medium">월</th>
              <th scope="col" className="py-1 text-right font-medium">뛴 거리</th>
              <th scope="col" className="py-1 pr-1 text-right font-medium">전달 대비</th>
            </tr>
          </thead>
          <tbody>
            {[...kmChartMonths].reverse().map((stat) => (
              <tr
                key={stat.month}
                className={`border-t border-stone-100 tabular-nums ${stat.month === month ? "bg-teal-50 font-semibold text-stone-800" : "text-stone-600"}`}
              >
                <td className="py-1.5 pl-1 text-left">
                  {/* 고른 달과 해가 다를 때만 연도를 붙입니다. */}
                  {stat.month.slice(0, 4) === month.slice(0, 4)
                    ? `${Number(stat.month.slice(5))}월`
                    : formatMonth(stat.month)}
                </td>
                <td className="py-1.5 text-right">
                  {stat.km ? formatKm(stat.km) : "-"}
                </td>
                <td className="py-1.5 pr-1 text-right">
                  {stat.change === 0
                    ? "-"
                    : `${stat.change > 0 ? "▲" : "▼"} ${formatKm(Math.abs(stat.change))}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        )}

        {/* 누적 상승고도: 이 달 숫자 + 최근 6달 비교 그래프와 표 */}
        <div className="mt-4 border-t border-stone-100 pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span className="font-semibold whitespace-nowrap text-stone-800">
              누적 상승고도
            </span>
            {/* 이 달 목표: 직접 적을 수 있어요. 비우면 일정에 적은 상승고도 합계를 씁니다. */}
            <label className="inline-flex items-center gap-1 text-lg font-semibold whitespace-nowrap text-stone-600">
              목표
              <input
                key={`${month}:${hasOwnGoal ? plannedGain : "auto"}`}
                type="number"
                inputMode="numeric"
                min={0}
                step={100}
                defaultValue={hasOwnGoal ? plannedGain : ""}
                placeholder={segmentGainSum(month) ? String(segmentGainSum(month)) : "적기"}
                aria-label={`${formatMonth(month)} 상승고도 목표 (m)`}
                onBlur={(event) => saveGainGoal(event.currentTarget)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                  }
                }}
                className="w-24 rounded-md border border-stone-300 bg-white px-2 py-0.5 text-right text-base font-semibold text-stone-800 placeholder:font-normal placeholder:text-stone-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-100 focus:outline-none"
              />
              <span className="text-base">m</span>
            </label>
          </div>
          <p className="mt-1 text-2xl font-bold tracking-tight text-orange-600">
            ↑{formatM(doneGain)}
            {plannedGain > 0 && (
              <span className="ml-2 text-base font-semibold text-stone-600">
                달성률 {Math.round((doneGain / plannedGain) * 100)}%
              </span>
            )}
          </p>
          <p className="mt-1 text-sm text-stone-500">
            {plannedGain === 0
              ? "목표 칸에 이 달 상승고도 목표(m)를 적으면 계획과 달성률이 계산돼요."
              : diffGain > 0
                ? `계획보다 ${formatM(diffGain)} 더 올랐어요.`
                : diffGain === 0
                  ? "이 달 계획한 상승고도를 모두 올랐어요."
                  : `남은 상승 ${formatM(-diffGain)}`}
          </p>

          {/* 주별 합계: 월~일 한 주마다 오른 높이 */}
          <WeekTotalsRow
            weeks={weekTotals}
            today={today}
            valueOf={(week) => week.gain}
            format={formatM}
            tone="orange"
          />

          {/* 월별 비교 그래프: 버튼을 누르면 펼쳐집니다. */}
          <ChartToggle
            open={showGainChart}
            onToggle={() => setShowGainChart((open) => !open)}
            controls="gain-chart"
            label="월별"
          />
          {showGainChart && (
          <div id="gain-chart">
          {/* 막대 = 실제로 오른 높이, 가로선 = 계획 */}
          <div className="mt-4 flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-stone-700">
              월별 비교 (최근 6달)
            </span>
            <span className="flex items-center gap-3 text-xs text-stone-500">
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 rounded-sm bg-orange-600"
                />
                실제
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block h-0.5 w-3 bg-stone-700"
                />
                계획
              </span>
            </span>
          </div>
          <div className="mt-3 pl-11">
            <div className="relative h-36">
              {/* 눈금선: 0, 가운데, 맨 위 */}
              {[0, 0.5, 1].map((fraction) => (
                <div
                  key={fraction}
                  aria-hidden="true"
                  className={`absolute inset-x-0 border-t ${fraction === 0 ? "border-stone-300" : "border-stone-100"}`}
                  style={{ bottom: `${fraction * 100}%` }}
                >
                  <span className="absolute -left-11 w-10 -translate-y-1/2 pr-1 text-right text-[10px] text-stone-400 tabular-nums">
                    {formatM(scaleMax * fraction)}
                  </span>
                </div>
              ))}
              {/* 막대: 누르면 그 달로 넘어갑니다. 올려 두면 숫자가 보여요. */}
              <div className="absolute inset-0 flex items-end gap-2">
                {chartMonths.map((stat, i) => {
                  const selected = stat.month === month;
                  return (
                    <button
                      key={stat.month}
                      type="button"
                      onClick={() => setPickedMonth(stat.month)}
                      aria-label={`${formatMonth(stat.month)} 실제 ${formatM(stat.done)}, 계획 ${formatM(stat.planned)}`}
                      className={`group relative flex h-full flex-1 items-end justify-center rounded-md transition hover:bg-orange-50 focus-visible:bg-orange-50 focus-visible:outline-none ${selected ? "bg-stone-100/70" : ""}`}
                    >
                      {stat.done > 0 && (
                        <span
                          className="w-full max-w-7 rounded-t-[4px] bg-orange-600 transition-all duration-500"
                          style={{ height: `${(stat.done / scaleMax) * 100}%` }}
                        />
                      )}
                      {stat.planned > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-1 h-0.5 rounded bg-stone-700"
                          style={{ bottom: `${(stat.planned / scaleMax) * 100}%` }}
                        />
                      )}
                      {/* 말풍선 */}
                      <span
                        className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md bg-stone-800 px-2 py-1 text-left text-xs whitespace-nowrap text-white shadow-md group-hover:block group-focus-visible:block ${
                          i === 0
                            ? "left-0"
                            : i === chartMonths.length - 1
                              ? "right-0"
                              : "left-1/2 -translate-x-1/2"
                        }`}
                      >
                        <span className="block font-semibold">
                          {formatMonth(stat.month)}
                        </span>
                        실제 ↑{formatM(stat.done)} · 계획 ↑{formatM(stat.planned)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            {/* 달 이름 */}
            <div className="mt-1 flex gap-2" aria-hidden="true">
              {chartMonths.map((stat) => (
                <span
                  key={stat.month}
                  className={`flex-1 text-center text-xs ${stat.month === month ? "font-bold text-stone-800" : "text-stone-500"}`}
                >
                  {Number(stat.month.slice(5))}월
                </span>
              ))}
            </div>
          </div>

          {/* 표: 같은 숫자를 줄로 보여 주고, 전달과 비교합니다. */}
          <table className="mt-4 w-full text-sm whitespace-nowrap [&_td+td]:pl-2 [&_th+th]:pl-2">
            <caption className="sr-only">월별 누적 상승고도</caption>
            <thead>
              <tr className="text-xs text-stone-500">
                <th scope="col" className="py-1 pl-1 text-left font-medium">월</th>
                <th scope="col" className="py-1 text-right font-medium">계획</th>
                <th scope="col" className="py-1 text-right font-medium">실제</th>
                <th scope="col" className="py-1 text-right font-medium">달성률</th>
                <th scope="col" className="py-1 pr-1 text-right font-medium">전달 대비</th>
              </tr>
            </thead>
            <tbody>
              {[...chartMonths].reverse().map((stat) => {
                const selected = stat.month === month;
                return (
                  <tr
                    key={stat.month}
                    className={`border-t border-stone-100 tabular-nums ${selected ? "bg-orange-50 font-semibold text-stone-800" : "text-stone-600"}`}
                  >
                    <td className="py-1.5 pl-1 text-left">
                      {/* 고른 달과 해가 다를 때만 연도를 붙입니다. 예: 12월, 2025년 12월 */}
                      {stat.month.slice(0, 4) === month.slice(0, 4)
                        ? `${Number(stat.month.slice(5))}월`
                        : formatMonth(stat.month)}
                    </td>
                    <td className="py-1.5 text-right">
                      {stat.planned ? formatM(stat.planned) : "-"}
                    </td>
                    <td className="py-1.5 text-right">
                      {stat.done ? formatM(stat.done) : "-"}
                    </td>
                    <td className="py-1.5 text-right">
                      {stat.planned
                        ? `${Math.round((stat.done / stat.planned) * 100)}%`
                        : "-"}
                    </td>
                    <td className="py-1.5 pr-1 text-right">
                      {stat.change === 0
                        ? "-"
                        : `${stat.change > 0 ? "▲" : "▼"} ${formatM(Math.abs(stat.change))}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
          )}
        </div>
      </div>
    </>
  );
}
