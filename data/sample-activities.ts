// 예시 데이터입니다.
// 화면(app/page.tsx)이 이 목록을 읽어서 보여 줍니다.

// 훈련 한 구간의 모양. 구간마다 "완료" 체크 칸이 하나씩 생깁니다.
export type Segment = {
  id: string; // 구간마다 다른 번호 (체크한 것을 기억할 때 씁니다)
  label: string; // 구간 이름 (체크 칸 옆에 보입니다)
  km: number; // 거리 (km). 완료하면 월간 마일리지에 더해집니다.
  gain?: number; // 상승고도 (m, 오르막을 오른 높이의 합). 안 적었으면 비워 둡니다.
};

// 기록 한 건의 모양
export type Activity = {
  id: string; // 기록마다 다른 번호
  title: string; // 제목
  date: string; // 날짜 (연-월-일)
  category: string; // 분류
  memo: string; // 메모
  segments: Segment[]; // 구간 목록. 구간이 하나면 체크 칸도 하나입니다.
};

// 예시 기록 3건 (날짜 순서로 적었습니다)
export const sampleActivities: Activity[] = [
  {
    id: "3",
    title: "명봉산 2회전(22k)\n+로드(8k)",
    date: "2026-12-05",
    category: "30k",
    memo: "",
    segments: [
      { id: "3-trail", label: "명봉산 2회전", km: 22 },
      { id: "3-road", label: "로드", km: 8 },
    ],
  },
  {
    id: "2",
    title: "업힐 인터벌 30회\n+ 근력운동(계단) 5세트",
    date: "2026-12-10",
    category: "업힐 인터벌",
    memo: "",
    segments: [{ id: "2", label: "업힐 인터벌", km: 10 }],
  },
  {
    id: "1",
    title: "긴 오르막 2회전(20k)",
    date: "2026-12-12",
    category: "20k~",
    memo: "",
    segments: [{ id: "1", label: "가산산성", km: 20 }],
  },
];
