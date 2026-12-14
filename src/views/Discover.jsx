import React, { useEffect, useState } from "react";
import { apiHeaders } from "../supabase.js";
import BackButton from "./BackButton.jsx";
import { useT } from "../lib/i18nContext.js";

// Browse an artist's catalogue on Deezer (no key): albums & singles -> an album's
// tracks -> add any to the library. Reuses the search picker's row styling.
export default function Discover({ artist, language, onBack, onCreate, flash }) {
  const t = useT();
  const [albums, setAlbums] = useState(null);     // null = loading
  const [sel, setSel] = useState(null);           // the opened album { id, name }
  const [tracks, setTracks] = useState(null);     // null = loading
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState({});         // track titles already added
  const [err, setErr] = useState("");             // request error, shown instead of "nothing found"

  useEffect(() => {
    let live = true;
    setAlbums(null);
    setErr("");
    fetch(`/api/resolve?artist=${encodeURIComponent(artist)}`, { headers: apiHeaders() })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!live) return;
        if (!r.ok) setErr(`${t("discNone")} (${r.status}${j.error ? ": " + j.error : ""})`);
        setAlbums(Array.isArray(j.albums) ? j.albums : []);
      })
      .catch((e) => { if (live) { setErr(String(e && e.message || e)); setAlbums([]); } });
    return () => { live = false; };
  }, [artist]);

  async function openAlbum(al) {
    setSel(al); setTracks(null); setAdded({});
    try {
      const r = await fetch(`/api/resolve?albumId=${encodeURIComponent(al.id)}`, { headers: apiHeaders() });
      const j = await r.json();
      setTracks(Array.isArray(j.results) ? j.results : []);
    } catch { setTracks([]); }
  }

  async function addTrack(tk) {
    if (adding || added[tk.title]) return;
    setAdding(true);
    const s = await onCreate({ language, artist: tk.artist || artist, album: tk.album || (sel ? sel.name : ""), title: tk.title, stay: true });
    if (s) { setAdded((a) => ({ ...a, [tk.title]: true })); if (flash) flash(t("tSaved")); }
    setAdding(false);
  }

  const back = sel ? () => { setSel(null); setTracks(null); } : onBack;

  return (
    <>
      <div className="rbar">
        <BackButton onClick={back} />
        <div className="ttl"><h2>{sel ? sel.name : artist}</h2><p>{sel ? t("discAlbumSub") : t("discArtistSub")}</p></div>
      </div>
      <div className="editor">
        {!sel ? (
          albums === null ? <div className="noresults">{t("loading")}</div>
          : albums.length === 0 ? <div className="noresults">{err || t("discNone")}</div>
          : <div className="results">{albums.map((al) => (
              <button key={al.id} className="sresult" onClick={() => openAlbum(al)}>
                <span className="meta">
                  <h3>{al.name}</h3>
                  <p>{[al.type === "single" ? t("single") : t("album"), al.year, al.tracks ? `${al.tracks} ${t("tracksWord")}` : ""].filter(Boolean).join(" · ")}</p>
                </span>
                <span className="pickarrow">›</span>
              </button>
            ))}</div>
        ) : (
          tracks === null ? <div className="noresults">{t("loading")}</div>
          : tracks.length === 0 ? <div className="noresults">{t("discNone")}</div>
          : <div className="results">{tracks.map((tk, i) => (
              <button key={i} className="sresult" onClick={() => addTrack(tk)} disabled={adding || !!added[tk.title]}>
                <span className="meta">
                  <h3>{tk.title}</h3>
                  <p>{[tk.artist, tk.album].filter(Boolean).join(" · ")}</p>
                </span>
                <span className="pickarrow">{added[tk.title] ? "✓" : "＋"}</span>
              </button>
            ))}</div>
        )}
      </div>
    </>
  );
}
