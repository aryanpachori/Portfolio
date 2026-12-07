"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import GlobeWrapper from "./GlobeWrapper";
import ErrorBoundary from "./ErrorBoundary";
import { COUNTRY_CENTROIDS } from "@/data/countryCentroids";

const GLOBE_SIZE = 460;

const RENDERER_CONFIG = {
  antialias: true,
  alpha: true,
  failIfMajorPerformanceCaveat: false,
  powerPreference: "default" as const,
};

interface VisitorData {
  country_code: string;
  country_name?: string;
  count: number;
}

interface VisitorPoint {
  lat: number;
  lng: number;
  count: number;
  country: string;
  size: number;
  color: string;
}

function GlobeFallback({ totalVisitors }: { totalVisitors: number }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
      }}
    >
      <p
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: "9px",
          letterSpacing: "0.2em",
          color: "var(--text-muted)",
          marginBottom: "14px",
          textTransform: "uppercase",
        }}
      >
        Visitors From
      </p>
      <div
        style={{
          width: GLOBE_SIZE,
          height: GLOBE_SIZE,
          borderRadius: "50%",
          border: "1px solid var(--bg-secondary)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background:
            "radial-gradient(circle at 35% 30%, rgba(148,137,121,0.25), transparent 55%), #1a1f27",
        }}
      >
        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "11px",
            color: "var(--text-muted)",
            letterSpacing: "0.08em",
          }}
        >
          MAP UNAVAILABLE
        </span>
      </div>
      {totalVisitors > 0 && (
        <p
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "10px",
            letterSpacing: "0.1em",
            color: "var(--text-muted)",
            marginTop: "12px",
            textAlign: "center",
          }}
        >
          {totalVisitors.toLocaleString()}{" "}
          <span style={{ color: "var(--accent)" }}>engineers</span> worldwide
        </p>
      )}
    </div>
  );
}

function setAutoRotate(globe: any, on: boolean) {
  try {
    const controls = globe?.controls?.();
    if (controls) controls.autoRotate = on;
  } catch {
    /* ignore */
  }
}

function isWebGlFailure(msg: string) {
  return /webgl|WebGLRenderer|Error creating WebGL/i.test(msg);
}

function VisitorGlobeInner() {
  const globeEl = useRef<any>(null);
  const [hexData, setHexData] = useState<any[]>([]);
  const [visitorPoints, setVisitorPoints] = useState<VisitorPoint[]>([]);
  const [totalVisitors, setTotalVisitors] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [client, setClient] = useState(false);
  const hoveringRef = useRef(false);

  // Mount globe only after client hydration — no upfront WebGL probe (those false-negative).
  useEffect(() => {
    setClient(true);

    const onError = (event: ErrorEvent) => {
      const msg = event.message || String(event.error || "");
      if (!isWebGlFailure(msg)) return;
      setFailed(true);
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const msg =
        typeof reason === "string"
          ? reason
          : reason?.message || String(reason || "");
      if (!isWebGlFailure(msg)) return;
      setFailed(true);
      event.preventDefault();
    };

    window.addEventListener("error", onError, true);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError, true);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  useEffect(() => {
    fetch(
      "https://raw.githubusercontent.com/vasturiano/react-globe.gl/master/example/datasets/ne_110m_admin_0_countries.geojson"
    )
      .then((r) => r.json())
      .then((data) => setHexData(data.features))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/visitor")
      .then((r) => r.json())
      .then((data: VisitorData[]) => {
        const rows = Array.isArray(data) ? data : [];
        const points: VisitorPoint[] = rows
          .filter((v) => COUNTRY_CENTROIDS[v.country_code])
          .map((v) => ({
            lat: COUNTRY_CENTROIDS[v.country_code][0],
            lng: COUNTRY_CENTROIDS[v.country_code][1],
            count: v.count,
            country: v.country_code,
            size: Math.min(1.1, 0.45 + v.count * 0.04),
            color: v.country_code === "IN" ? "#DFD0B8" : "#948979",
          }));
        if (!points.find((p) => p.country === "IN")) {
          points.push({
            lat: 20.5937,
            lng: 78.9629,
            count: 0,
            country: "IN",
            size: 0.55,
            color: "#DFD0B8",
          });
        }
        setVisitorPoints(points);
        setTotalVisitors(rows.reduce((s, v) => s + (Number(v.count) || 0), 0));
      })
      .catch(() => {
        setVisitorPoints([
          {
            lat: 20.5937,
            lng: 78.9629,
            count: 0,
            country: "IN",
            size: 0.55,
            color: "#DFD0B8",
          },
        ]);
      });
  }, []);

  const handleGlobeReady = useCallback(() => {
    try {
      if (!globeEl.current) return;
      globeEl.current.pointOfView?.({ lat: 20, lng: 78, altitude: 1.35 }, 0);
      const controls = globeEl.current.controls?.();
      if (controls) {
        controls.autoRotate = true;
        controls.autoRotateSpeed = 0.35;
        controls.enableZoom = false;
        controls.enablePan = false;
        controls.rotateSpeed = 0.6;
      }
      // Confirm a live GL context exists
      const renderer = globeEl.current.renderer?.();
      const gl = renderer?.getContext?.();
      if (gl && typeof gl.isContextLost === "function" && gl.isContextLost()) {
        setFailed(true);
        return;
      }
      setReady(true);
    } catch (err) {
      console.warn("[VisitorGlobe] ready failed", err);
      setFailed(true);
    }
  }, []);

  const hexColor = useCallback(
    (d: any) => {
      const iso = d.properties?.ISO_A2;
      const isVisited = visitorPoints.some((v) => v.country === iso);
      return isVisited ? "rgba(148,137,121,0.9)" : "rgba(57,62,70,0.55)";
    },
    [visitorPoints]
  );

  const hexLabel = useCallback(
    (d: any) => {
      const iso = d.properties?.ISO_A2;
      const visitor = visitorPoints.find((v) => v.country === iso);
      if (!visitor || visitor.count === 0) return "";
      return `<div class="scene-tooltip">${d.properties.NAME}: ${visitor.count} visit${visitor.count > 1 ? "s" : ""}</div>`;
    },
    [visitorPoints]
  );

  const ringColor = useCallback(
    () => (t: number) => `rgba(74,222,128,${1 - t})`,
    []
  );

  const pointColor = useCallback(
    (d: any) => (d.country === "IN" ? "#DFD0B8" : "#4ade80"),
    []
  );

  const onHexHover = useCallback((hex: any) => {
    hoveringRef.current = !!hex;
    setAutoRotate(globeEl.current, !hex);
  }, []);

  const onPointHover = useCallback((point: any) => {
    hoveringRef.current = !!point;
    setAutoRotate(globeEl.current, !point);
  }, []);

  if (failed) return <GlobeFallback totalVisitors={totalVisitors} />;
  if (!client) {
    return (
      <div
        style={{
          width: GLOBE_SIZE,
          height: GLOBE_SIZE + 40,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div className="globe-loader" />
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
      }}
    >
      <p
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: "9px",
          letterSpacing: "0.2em",
          color: "var(--text-muted)",
          marginBottom: "14px",
          textTransform: "uppercase",
        }}
      >
        Visitors From
      </p>

      <div
        className="globe-container"
        style={{
          width: GLOBE_SIZE,
          height: GLOBE_SIZE,
          opacity: ready ? 1 : 0.3,
          transition: "opacity 0.8s ease",
          cursor: "grab",
          touchAction: "none",
        }}
        onPointerEnter={() => setAutoRotate(globeEl.current, false)}
        onPointerLeave={() => {
          hoveringRef.current = false;
          setAutoRotate(globeEl.current, true);
        }}
      >
        <GlobeWrapper
          ref={globeEl}
          width={GLOBE_SIZE}
          height={GLOBE_SIZE}
          rendererConfig={RENDERER_CONFIG}
          onGlobeReady={handleGlobeReady}
          backgroundColor="rgba(0,0,0,0)"
          showAtmosphere={true}
          atmosphereColor="#948979"
          atmosphereAltitude={0.12}
          globeImageUrl="https://unpkg.com/three-globe/example/img/earth-dark.jpg"
          enablePointerInteraction={true}
          hexPolygonsData={hexData}
          hexPolygonResolution={3}
          hexPolygonMargin={0.2}
          hexPolygonAltitude={0.01}
          hexPolygonColor={hexColor}
          hexPolygonLabel={hexLabel}
          onHexHover={onHexHover}
          pointsData={visitorPoints}
          pointLat="lat"
          pointLng="lng"
          pointColor={pointColor}
          pointAltitude={0.02}
          pointRadius="size"
          pointsMerge={false}
          onPointHover={onPointHover}
          ringsData={visitorPoints.filter((v) => v.count > 0)}
          ringLat="lat"
          ringLng="lng"
          ringMaxRadius={3.2}
          ringPropagationSpeed={1.2}
          ringRepeatPeriod={1400}
          ringColor={ringColor}
          ringAltitude={0.01}
        />
      </div>

      {totalVisitors > 0 && (
        <p
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "10px",
            letterSpacing: "0.1em",
            color: "var(--text-muted)",
            marginTop: "12px",
            textAlign: "center",
          }}
        >
          {totalVisitors.toLocaleString()}{" "}
          <span style={{ color: "var(--accent)" }}>engineers</span> worldwide
        </p>
      )}
    </div>
  );
}

export default function VisitorGlobe() {
  return (
    <ErrorBoundary fallback={<GlobeFallback totalVisitors={0} />}>
      <VisitorGlobeInner />
    </ErrorBoundary>
  );
}
