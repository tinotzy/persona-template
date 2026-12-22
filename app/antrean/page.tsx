"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Download, Layers, Loader2, Trash2, Video } from "lucide-react";

import {
  MAX_QUEUE_JOBS,
  clearQueue,
  deleteQueueJob,
  queueJobLabel,
  queueJobFilledSlots,
  queueSummaryLabel,
  readQueue,
  type QueueJob,
} from "@/lib/editor/export-queue";
import {
  downloadRecorded,
  pickRecorderMime,
  recordJob,
  type RecordedJob,
} from "@/lib/editor/record-job";

/**
 * The export queue: everything filled in the workbench, recorded one clip after another.
 *
 * This page is deliberately small. It lists what the workbench saved, and it records the
 * list in order — no editing, because editing still belongs to the workbench, and no
 * upload, because the photos never leave the browser.
 */
export default function QueuePage() {
  const [jobs, setJobs] = useState<QueueJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [progress, setProgress] = useState(0);
  const [finished, setFinished] = useState<Array<{ label: string; recorded: RecordedJob }>>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const cancelRef = useRef({ cancelled: false });

  const refresh = useCallback(async () => {
    try {
      setJobs(await readQueue());
      setStorageError(null);
    } catch (caught) {
      setStorageError(
        caught instanceof Error ? caught.message : "Nggak bisa membaca antrean di browser ini.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const remove = async (id: string) => {
    if (running) return;
    try {
      setJobs(await deleteQueueJob(id));
    } catch {
      setStorageError("Nggak bisa menghapus klip dari antrean.");
    }
  };

  const wipe = async () => {
    if (running) return;
    try {
      await clearQueue();
      setJobs([]);
      setFinished([]);
    } catch {
      setStorageError("Nggak bisa mengosongkan antrean.");
    }
  };

  /**
   * Record the queue front to back. Each job records against its own template settings, so
   * one browser session can produce clips for several templates without reopening them.
   */
  const recordQueue = async () => {
    if (running || jobs.length === 0) return;
    if (!pickRecorderMime()) {
      setFailure("Browser ini nggak bisa merekam video. Coba Chrome, Edge, atau Safari 14.5+.");
      return;
    }

    cancelRef.current = { cancelled: false };
    setRunning(true);
    setFailure(null);
    setFinished([]);

    const done: Array<{ label: string; recorded: RecordedJob }> = [];
    for (let index = 0; index < jobs.length; index += 1) {
      if (cancelRef.current.cancelled) break;
      const job = jobs[index];
      if (!job) break;
      setCurrentIndex(index);
      setProgress(0);
      try {
        const recorded = await recordJob(job, {
          onProgress: setProgress,
          signal: cancelRef.current,
        });
        downloadRecorded(recorded, job);
        done.push({ label: queueJobLabel(job), recorded });
        setFinished([...done]);
        // A recorded job leaves the queue, so a refresh never re-records it by accident.
        setJobs(await deleteQueueJob(job.id));
      } catch (caught) {
        setFailure(
          caught instanceof Error
            ? caught.message
            : "Satu klip gagal direkam. Klip itu tetap ada di antrean.",
        );
        break;
      }
    }

    setCurrentIndex(-1);
    setProgress(0);
    setRunning(false);
  };

  const summary = queueSummaryLabel(jobs);

  return (
    <div className="mx-auto w-full max-w-shell px-4 py-10 sm:px-6 lg:px-10">
      <Link
        href="/explore"
        className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-mute hover:text-ink"
      >
        <ArrowLeft className="h-3 w-3" strokeWidth={2.8} />
        Kembali ke katalog
      </Link>

      <h1 className="mt-4 text-3xl font-black uppercase leading-[0.95] tracking-[-0.02em] sm:text-4xl">
        Antrean ekspor
      </h1>
      <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-ink-soft">
        Isi sebuah template di workbench, tekan <strong>Tambah ke antrean</strong>, lalu isi
        template berikutnya. Di sini semuanya direkam berurutan dan langsung diunduh, tanpa
        membuka satu per satu.
      </p>
      <p className="mt-1.5 max-w-2xl text-[11.5px] leading-relaxed text-ink-mute">
        Antrean hidup di IndexedDB browser ini — fotonya nggak pernah diunggah, tapi juga nggak
        ikut pindah ke perangkat lain. Menghapus data situs akan mengosongkannya.
      </p>

      <section className="mt-6 rounded-2xl border border-line bg-paper-dim p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em]">
            <Layers className="h-3.5 w-3.5" strokeWidth={2.6} />
            {summary}
          </p>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={recordQueue}
              disabled={running || loading || jobs.length === 0}
              className="btn btn-primary btn-sm disabled:opacity-50"
            >
              {running ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={3} />
              ) : (
                <Video className="h-3.5 w-3.5" strokeWidth={2.6} />
              )}
              {running ? "Merekam…" : "Rekam antrean"}
            </button>
            <button
              type="button"
              onClick={wipe}
              disabled={running || jobs.length === 0}
              className="btn btn-sm btn-paper disabled:opacity-50"
            >
              Kosongkan
            </button>
          </div>
        </div>

        {running ? (
          <div className="mt-3">
            <p role="status" className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink/70">
              Klip {currentIndex + 1} dari {jobs.length} · {Math.round(progress * 100)}%
            </p>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
              <div
                className="h-full bg-ink transition-[width] duration-150"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
            <p className="mt-1 text-[10.5px] leading-relaxed text-ink-mute">
              Jangan tutup tab ini. Tiap klip direkam real-time, jadi satu antrean bisa makan
              waktu sepanjang total durasinya.
            </p>
          </div>
        ) : null}

        {failure ? (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-line bg-coral px-2.5 py-2 text-[11.5px] leading-relaxed"
          >
            {failure}
          </p>
        ) : null}

        {storageError ? (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-line bg-coral px-2.5 py-2 text-[11.5px] leading-relaxed"
          >
            {storageError}
          </p>
        ) : null}

        {loading ? (
          <p className="mt-3 text-[11.5px] text-ink-mute">Membaca antrean…</p>
        ) : jobs.length === 0 ? (
          <p className="mt-3 text-[12px] leading-relaxed text-ink-soft">
            Belum ada klip menunggu. Buka sebuah template, isi slotnya, lalu tekan{" "}
            <strong>Tambah ke antrean</strong> di panel ekspor.
          </p>
        ) : (
          <ol className="mt-3 space-y-1.5">
            {jobs.map((job, index) => (
              <li
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper px-2.5 py-2"
              >
                <div className="min-w-0">
                  <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-ink/50">
                    {index === currentIndex && running ? "merekam sekarang" : `klip ${index + 1}`}
                  </p>
                  <p className="truncate text-[12px] font-semibold">{queueJobLabel(job)}</p>
                  <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink/45">
                    {queueJobFilledSlots(job)} foto · {job.fill} · preset {job.presetId}
                    {job.pacing ? " · pacing manual" : ""}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <Link
                    href={`/t/${job.templateId}`}
                    className="btn btn-sm btn-paper"
                    aria-label={`Buka template ${job.title}`}
                  >
                    Template
                  </Link>
                  <button
                    type="button"
                    onClick={() => remove(job.id)}
                    disabled={running}
                    aria-label={`Hapus ${job.title} dari antrean`}
                    className="btn btn-sm btn-paper disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={2.6} />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}

        {finished.length > 0 ? (
          <div className="mt-3 rounded-xl border border-line bg-green px-2.5 py-2">
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.14em]">
              {finished.length} klip selesai — unduhan dimulai otomatis
            </p>
            <ul className="mt-1 space-y-0.5">
              {finished.map((entry, index) => (
                <li key={`${entry.label}-${index}`} className="flex items-center gap-1.5 text-[11px]">
                  <Download className="h-3 w-3 shrink-0" strokeWidth={2.6} />
                  <span className="truncate">{entry.label}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[10.5px] leading-relaxed text-ink-soft">
              Kalau browser memblokir unduhan beruntun, izinkan unduhan ganda untuk situs ini.
            </p>
          </div>
        ) : null}

        <p className="mt-3 font-mono text-[9px] uppercase leading-relaxed tracking-[0.1em] text-ink/45">
          Maksimal {MAX_QUEUE_JOBS} klip · rekaman berjalan real-time di tab ini · foto nggak
          pernah diunggah
        </p>
      </section>
    </div>
  );
}
