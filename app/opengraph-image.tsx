import { ImageResponse } from "next/og";


export const alt = "Persona Template — CapCut templates and Alight Motion presets";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#FFD928",
          padding: 40,
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            border: "10px solid #151515",
            padding: 44,
            background: "#F5F0E6",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div
              style={{
                display: "flex",
                background: "#151515",
                color: "#FFD928",
                padding: "10px 18px",
                fontSize: 22,
                letterSpacing: 4,
              }}
            >
              TEMPLATE INDEX
            </div>
            <div style={{ fontSize: 22, letterSpacing: 3, color: "#57534E" }}>
              BY TINOXD
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              marginTop: 40,
              fontSize: 108,
              fontWeight: 900,
              lineHeight: 0.92,
              letterSpacing: -4,
              color: "#151515",
            }}
          >
            <span>PERSONA</span>
            <span>TEMPLATE</span>
          </div>

          <div
            style={{
              display: "flex",
              marginTop: 32,
              fontSize: 28,
              color: "#2B2B2B",
              maxWidth: 820,
            }}
          >
            CapCut templates and Alight Motion presets, indexed with real metadata and MP4 previews.
          </div>

          <div style={{ display: "flex", gap: 14, marginTop: "auto" }}>
            {["CAPCUT", "ALIGHT MOTION", "REAL DATA"].map((label) => (
              <div
                key={label}
                style={{
                  display: "flex",
                  border: "4px solid #151515",
                  padding: "8px 14px",
                  fontSize: 20,
                  letterSpacing: 2,
                  color: "#151515",
                }}
              >
                {label}
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
