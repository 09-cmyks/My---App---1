import { sampleActivities } from "@/data/sample-activities";
import { siteDescription, siteTitle } from "@/data/site";
import { BackupPanel } from "./backup-panel";
import { CloudPanel } from "./cloud-panel";
import { RaceDday } from "./race-dday";
import { TrainingTimeline } from "./training-timeline";

export default function Home() {
  return (
    // 배경: public/trail-bg.webp 사진을 화면 전체에 깔고, 스크롤해도 사진은 제자리에 둡니다.
    <div className="min-h-screen bg-[url('/trail-bg.webp')] bg-cover bg-fixed bg-center">
      {/* 사진 위에 옅은 그늘을 덮어 글자가 잘 읽히게 합니다. 어두운 사진이라 위아래만 살짝 더 어둡게. */}
      <div className="min-h-screen bg-linear-to-b from-black/40 via-black/5 to-black/30">
        <main className="mx-auto w-full max-w-xl px-4 py-10">
          <header className="text-white drop-shadow-md">
            <h1 className="-ml-0.5 text-5xl font-bold tracking-tight">{siteTitle}</h1>
            <p className="mt-2 ml-1 font-extrabold text-black [-webkit-text-stroke:0.5px_black]">{siteDescription}</p>
            <RaceDday />
          </header>

          {/* 기록 부분은 반투명한 흰 판 위에 올립니다. */}
          <div className="mt-10 rounded-2xl bg-stone-50/85 p-5 shadow-lg backdrop-blur-sm">
            <section>
              <h2 className="text-lg font-semibold">훈련 일정</h2>

              <TrainingTimeline activities={sampleActivities} />
            </section>

            <div className="mt-10 border-t border-stone-200 pt-5">
              <CloudPanel />
              <p className="mt-6 text-sm text-stone-600">
                혹시 모를 때를 위해 백업 파일을 내려받아 두세요.
              </p>
              <BackupPanel />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
