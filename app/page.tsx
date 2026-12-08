import { sampleActivities } from "@/data/sample-activities";
import { siteDescription, siteTitle } from "@/data/site";
import { TrainingTimeline } from "./training-timeline";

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

export default function Home() {
  const items = sampleActivities.map((activity) => ({
    ...activity,
    dateLabel: formatDate(activity.date),
  }));

  return (
    // 배경: public/trail-bg.webp 사진을 화면 전체에 깔고, 스크롤해도 사진은 제자리에 둡니다.
    <div className="min-h-screen bg-[url('/trail-bg.webp')] bg-cover bg-fixed bg-center">
      {/* 사진 위에 옅은 그늘을 덮어 글자가 잘 읽히게 합니다. 어두운 사진이라 위아래만 살짝 더 어둡게. */}
      <div className="min-h-screen bg-linear-to-b from-black/40 via-black/5 to-black/30">
        <main className="mx-auto w-full max-w-xl px-4 py-10">
          <header className="text-white drop-shadow-md">
            <h1 className="text-3xl font-bold tracking-tight">{siteTitle}</h1>
            <p className="mt-2 text-white/90">{siteDescription}</p>
          </header>

          {/* 기록 부분은 반투명한 흰 판 위에 올립니다. */}
          <div className="mt-10 rounded-2xl bg-stone-50/85 p-5 shadow-lg backdrop-blur-sm">
            <section>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">최근 기록</h2>
                <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-900">
                  예시 데이터
                </span>
              </div>

              <TrainingTimeline items={items} />
            </section>

            <p className="mt-10 text-sm text-stone-600">
              아직 기록을 추가하거나 저장할 수 없습니다. 위 세 건은 화면을 보여
              주기 위한 예시입니다.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
