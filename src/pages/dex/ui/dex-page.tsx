/** 표지 도감. 연도·월로 찾고, 이미지가 칸 가득 차게 채워집니다. */
export const CoverDex = ({ keyword }: { keyword: string }) => {
  const visible = useMemo(() => matches(keyword, '월간어부 (2026년 12월호)') ? [{ key: 'cover', src: '/cover-dex.jpg', alt: '월간어부 (2026년 12월호)' }] : [], [keyword]);
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  return (
    <>
      <Summary title="표지 도감" error={null} />
      {!matches(keyword, '월간어부 (2026년 12월호)') && <p role="status" className="cell-body text-muted">'{keyword.trim()}'에 맞는 표지가 없습니다.</p>}
      <ol className="dex-grid">
        {visible.map(({ key, src, alt }) => (
          <DexCard
            key={key}
            icon="layers"
            photo={
              <img
                src={src}
                alt={alt}
                className="w-full h-full object-cover"
                loading="lazy"
              />
            }
            hideInfo
            onClick={() => setZoomImage(src)}
          >
            <></>
          </DexCard>
        ))}
      </ol>
      {zoomImage && (
        <Modal title="표지 확대" onClose={() => setZoomImage(null)}>
          <img src={zoomImage} alt="확대된 표지" className="w-full h-auto" />
        </Modal>
      )}
    </>
  );
};