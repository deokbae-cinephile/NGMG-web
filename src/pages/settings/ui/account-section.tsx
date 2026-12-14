import { useState } from 'react';
import { signOut, useSession } from '@/entities/session';
import { useSubmitLock } from '@/shared/lib';
import { disablePush } from '../model/push';

/** 설정의 계정: 로그인한 이메일과 로그아웃. 계정을 바꿀 때(멤버 ↔ 게스트) 씁니다. */
export const AccountSection = () => {
  const session = useSession();
  const [busy, setBusy] = useState(false);
  const lock = useSubmitLock();

  const onSignOut = async () => {
    if (!window.confirm('이 기기에서 로그아웃할까요? 이 기기의 알림도 꺼집니다.')) return;
    if (!lock.tryLock()) return; // busy는 다음 렌더에야 바뀌어 빠른 연속 클릭을 못 막습니다.
    setBusy(true);
    // 로그아웃한 기기에 출조 알림이 계속 오지 않게 구독부터 지웁니다(로그인 토큰이 있을 때만 지울 수 있음). 못 지워도 로그아웃은 합니다.
    await disablePush().catch(() => undefined);
    await signOut(); // 로그인 화면으로 바뀌며 이 칸이 사라지므로 잠금은 풀지 않습니다.
  };

  return (
    <div className="flex flex-col items-start gap-2">
      {session?.user.email && <p className="break-all">{session.user.email}</p>}
      <p className="text-sm text-muted">이 기기에서만 로그아웃합니다. 저장 대기 중인 기록은 기기에 남아, 다시 로그인하면 올라갑니다.</p>
      {/* 글자 단추(앱 설치 단추와 같은 모양) */}
      <button type="button" className="button" disabled={busy} onClick={() => void onSignOut()}>
        {busy ? '로그아웃하는 중' : '로그아웃'}
      </button>
    </div>
  );
};
