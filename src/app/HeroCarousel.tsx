import { useRef, useState } from "react";

const slides = [
  { src: "/assets/hero-keonho.jpg", alt: "Kolase editorial Ahn Keon-ho dengan latar kuning", label: "Ahn Keon-ho", position: "object-[52%_35%]" },
  { src: "/assets/hero-caleste.jpg", alt: "Kolase editorial Caleste bernuansa merah muda", label: "Caleste", position: "object-[59%_40%]" },
  { src: "/assets/hero-freya.jpg", alt: "Poster editorial Freya dengan latar putih dan biru", label: "Freya", position: "object-[58%_38%]" },
];

export function HeroCarousel() {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const start = useRef<number | null>(null);
  const move = (step: number) => setIndex((current) => (current + step + slides.length) % slides.length);
  return <div role="region" aria-label="Galeri gambar NEXORA" aria-roledescription="karusel" className="absolute inset-0">
    <div className="absolute inset-0 overflow-hidden bg-[#302523]">
      <div className="flex h-full cursor-grab touch-pan-y select-none transition-transform duration-500 ease-out active:cursor-grabbing motion-reduce:transition-none"
        style={{ transform: `translateX(-${index * 100}%)` }}
        onPointerDown={(event) => { if (!event.isPrimary || event.button !== 0) return; start.current = event.clientX; event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerCancel={() => { start.current = null; }}
        onPointerUp={(event) => { if (start.current === null) return; const distance = event.clientX - start.current; start.current = null; if (Math.abs(distance) > 40) move(distance < 0 ? 1 : -1); }}>
        {slides.map((slide, i) => <div key={slide.src} aria-hidden={index !== i} className="h-full w-full shrink-0">
          {failed.includes(slide.src) ? <div className="flex h-full items-start justify-end p-6 text-sm text-white">Gambar {slide.label} tidak tersedia.</div> :
            <img src={slide.src} alt={slide.alt} draggable={false} className={`pointer-events-none h-full w-full !rounded-none object-cover ${slide.position}`} onError={() => setFailed((current) => [...current, slide.src])} />}
        </div>)}
      </div>
    </div>
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgba(0,0,0,.94)_0%,rgba(0,0,0,.80)_47%,rgba(0,0,0,.15)_77%,transparent_100%)] md:bg-[linear-gradient(90deg,rgba(0,0,0,.90)_0%,rgba(0,0,0,.76)_39%,rgba(0,0,0,.19)_72%,transparent_100%)]" />
    <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 mx-auto flex max-w-[1180px] px-5 md:bottom-7 md:justify-end lg:px-8" onKeyDown={(event) => { if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); move(event.key === "ArrowLeft" ? -1 : 1); } }}>
      <div className="pointer-events-auto flex items-center rounded-full border border-white/35 bg-black/75 px-1 text-white">
        <button type="button" onClick={() => move(-1)} aria-label="Gambar sebelumnya" className="grid size-11 place-items-center rounded-full hover:bg-white/20 focus-visible:!outline-white"><CarouselArrow reverse /></button>
        {slides.map((slide, i) => <button key={slide.src} type="button" aria-label={`Tampilkan ${slide.label}`} aria-pressed={index === i} onClick={() => setIndex(i)} className="grid size-11 place-items-center rounded-full focus-visible:!outline-white"><span className={`h-2 rounded-full transition-[width] motion-reduce:transition-none ${index === i ? "w-5 bg-[#4EFF6B]" : "w-2 bg-white/80"}`} /></button>)}
        <button type="button" onClick={() => move(1)} aria-label="Gambar berikutnya" className="grid size-11 place-items-center rounded-full hover:bg-white/20 focus-visible:!outline-white"><CarouselArrow /></button>
      </div>
    </div>
    <span className="sr-only" aria-live="polite">{slides[index].label}, gambar {index + 1} dari {slides.length}</span>
  </div>;
}

function CarouselArrow({ reverse = false }: { reverse?: boolean }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" className={reverse ? "rotate-180" : undefined}><path d="M4 12h15m-6-6 6 6-6 6" /></svg>;
}
