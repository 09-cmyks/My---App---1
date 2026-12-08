"use client";

// 백업 버튼입니다.
// - 백업 내려받기: 이 브라우저에 저장된 일정과 체크를 파일 하나(.json)로 내려받습니다.
// - 백업 불러오기: 그 파일을 고르면 내용을 이 브라우저로 되살립니다. (다른 컴퓨터로 옮길 때도 써요)

import { useState } from "react";
import { BACKUP_KEYS, CHANGE_EVENT } from "./training-timeline";

const APP_MARK = "monthly-training-log"; // 우리 앱 백업 파일인지 알아보는 표시

function todayForFileName() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function BackupPanel() {
  const [message, setMessage] = useState("");

  function download() {
    const data: Record<string, unknown> = {};
    for (const key of BACKUP_KEYS) {
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      try {
        data[key] = JSON.parse(raw);
      } catch {
        // 못 읽는 값은 빼고 담습니다.
      }
    }
    const file = {
      app: APP_MARK,
      version: 1,
      savedAt: new Date().toISOString(),
      data,
    };
    const blob = new Blob([JSON.stringify(file, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `training-backup-${todayForFileName()}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage("백업 파일을 내려받았어요.");
  }

  async function restore(file: File) {
    let data: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const backup = parsed as { app?: unknown; data?: unknown };
      if (
        !parsed ||
        typeof parsed !== "object" ||
        backup.app !== APP_MARK ||
        !backup.data ||
        typeof backup.data !== "object"
      ) {
        throw new Error("not a backup");
      }
      data = backup.data as Record<string, unknown>;
    } catch {
      setMessage("이 파일은 훈련 기록장 백업 파일이 아니에요.");
      return;
    }

    if (
      !window.confirm(
        "지금 이 브라우저의 일정과 체크를 백업 파일 내용으로 바꿀까요? 지금 내용은 사라져요.",
      )
    ) {
      return;
    }
    for (const key of BACKUP_KEYS) {
      if (key in data) {
        localStorage.setItem(key, JSON.stringify(data[key]));
      } else {
        localStorage.removeItem(key);
      }
    }
    window.dispatchEvent(new Event(CHANGE_EVENT)); // 화면을 새 내용으로 다시 그립니다.
    setMessage("백업을 불러왔어요.");
  }

  const buttonClass =
    "cursor-pointer rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm font-medium text-stone-700 transition hover:border-teal-400 hover:text-teal-700";

  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={download} className={buttonClass}>
          백업 내려받기
        </button>
        <label className={buttonClass}>
          백업 불러오기
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = ""; // 같은 파일을 다시 골라도 동작하게 비웁니다.
              if (file) void restore(file);
            }}
          />
        </label>
      </div>
      {message && (
        <p role="status" className="mt-2 text-sm text-teal-700">
          {message}
        </p>
      )}
    </div>
  );
}
