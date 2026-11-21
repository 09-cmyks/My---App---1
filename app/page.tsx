import { sampleActivities } from "@/data/sample-activities";
import { siteDescription, siteTitle } from "@/data/site";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-10">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">{siteTitle}</h1>
        <p className="mt-2 text-stone-600">{siteDescription}</p>
      </header>

      <section className="mt-8">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">최근 기록</h2>
          <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-900">
            예시 데이터
          </span>
        </div>

        <ul className="mt-4 space-y-3">
          {sampleActivities.map((activity) => (
            <li
              key={activity.id}
              className="rounded-xl border border-stone-200 bg-white p-4"
            >
              <div className="flex flex-wrap items-center gap-2 text-sm text-stone-600">
                <span className="rounded-md bg-teal-50 px-2 py-0.5 font-medium text-teal-800">
                  {activity.category}
                </span>
                <time dateTime={activity.date}>{activity.date}</time>
              </div>
              <h3 className="mt-2 font-semibold">{activity.title}</h3>
              <p className="mt-1 text-stone-600">{activity.memo}</p>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-8 text-sm text-stone-600">
        아직 기록을 추가하거나 저장할 수 없습니다. 위 세 건은 화면을 보여 주기
        위한 예시입니다.
      </p>
    </main>
  );
}
