import { useState } from 'react';
import { useRecordOutbox } from '@/entities/record';
import { useCanWrite } from '@/entities/session';
import { IconButton } from '@/shared/ui';

/** 오프라인에서 저장해 아직 올리지 못한 기록. 연결되면 자동으로 올리고, 눌러서 바로 올리거나 지울 수도 있습니다. */
export const SaveOutbox = () => {
  const { items, error, flush, discard } = useRecordOutbox();
  // 로그아웃해도 대기 항목은 남으므로, 보기만 하는 계정이 다른 사람의 올리지 않은 기록을 지우지 못하게 합니다.
  const canWrite = useCanWrite();
  const [open, setOpen] = useState(false);
  if (!items.length) return null;

  // 장소가 지워진 기록처럼 끝내 올라가지 않는 항목을 정리할 수 있게 합니다. 기기에만 있는 내용이라 되돌릴 수 없습니다.
  const onDiscard = (item: (typeof items)[number]) => {
    if (window.confirm(`'${item.label}' 기록의 저장 대기를 지울까요?\n아직 올리지 않은 내용과 사진이 사라지고, 되돌릴 수 없습니다.`)) void discard(item);
  };

  return (
    <div className="pending-ratings">
      <button type="button" className="pending-ratings-toggle" aria-expanded={open} aria-controls="save-outbox-list" onClick={() => setOpen(!open)}>
        {`저장 대기 ${items.length}건`}
      </button>
      {open && (
        <div id="save-outbox-list" className="pending-ratings-list">
          <p className="px-3 py-2 text-sm text-muted">{error || '연결되면 자동으로 올립니다.'}</p>
          <ul>
            {items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 px-3 py-2">
                {item.label}
                {canWrite && <IconButton icon="trash" label={`${item.label} 저장 대기 지우기`} onClick={() => onDiscard(item)} />}
              </li>
            ))}
          </ul>
          <div className="px-3 py-2">
            <IconButton icon="upload" label="지금 올리기" onClick={() => void flush()} />
          </div>
        </div>
      )}
    </div>
  );
};
