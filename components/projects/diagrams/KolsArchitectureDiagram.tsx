import { DiagramFrame } from "./DiagramFrame";
import { DiagramBox, DiagramArrow } from "./primitives";

const MARKER = "arrow-kols-architecture";

export function KolsArchitectureDiagram() {
  return (
    <DiagramFrame
      title="Kols Investment architecture: React/Redux SPA to a serverless Express API, backed by MongoDB (which also holds the market-data cache) and the Alpha Vantage and Finnhub market-data APIs, with GitHub Actions triggering scheduled internal jobs and Vercel's daily cron as a backup"
      markerId={MARKER}
      viewBox="0 0 820 260"
    >
      <DiagramBox
        x={20}
        y={20}
        width={220}
        height={64}
        label="React / Redux SPA"
        sublabel="Vite"
      />
      <DiagramBox
        x={300}
        y={20}
        width={230}
        height={64}
        label="Express API"
        sublabel="Serverless (Vercel)"
      />

      <DiagramArrow x1={240} y1={52} x2={300} y2={52} markerId={MARKER} />

      <DiagramBox
        x={20}
        y={160}
        width={230}
        height={64}
        label="MongoDB"
        sublabel="Data + market_cache (TTL)"
      />
      <DiagramBox
        x={280}
        y={160}
        width={240}
        height={64}
        label="Alpha Vantage / Finnhub"
        sublabel="Market data"
      />
      <DiagramBox
        x={550}
        y={160}
        width={250}
        height={64}
        label="GitHub Actions"
        sublabel="Alert checks (Vercel cron backup)"
      />

      <DiagramArrow x1={380} y1={84} x2={135} y2={160} markerId={MARKER} />
      <DiagramArrow x1={415} y1={84} x2={400} y2={160} markerId={MARKER} />
      <DiagramArrow x1={675} y1={160} x2={490} y2={84} markerId={MARKER} />
    </DiagramFrame>
  );
}
