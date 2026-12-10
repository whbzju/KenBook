import { useEffect, useRef, useState } from 'react';
import { Pause, Play, X } from 'lucide-react';
import type { EbookItem } from '../types/ebook';

interface Player {
  seekTo(t: number, allow: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  destroy(): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getPlaybackRate(): number;
  setPlaybackRate(rate: number): void;
}
type API = { Player: new (el: HTMLElement, config: object) => Player };
declare global {
  interface Window {
    YT?: API;
    onYouTubeIframeAPIReady?: () => void;
  }
}
let loading: Promise<API> | undefined;
function loadPlayer(): Promise<API> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!loading)
    loading = new Promise<API>((resolve, reject) => {
      const script = document.createElement('script');
      const prior = window.onYouTubeIframeAPIReady;
      const fail = () => {
        clearTimeout(timer);
        script.remove();
        loading = undefined;
        window.onYouTubeIframeAPIReady = prior;
        reject(new Error('无法连接 YouTube 播放器'));
      };
      const timer = window.setTimeout(fail, 15000);
      window.onYouTubeIframeAPIReady = () => {
        clearTimeout(timer);
        prior?.();
        if (window.YT?.Player) resolve(window.YT);
        else fail();
      };
      script.onerror = fail;
      script.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(script);
    });
  return loading;
}
const clock = (t: number) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
export function YouTubeAudioDock({
  book,
  seek,
  onClose,
  jump
}: {
  book: EbookItem;
  seek: { seconds: number };
  onClose: () => void;
  jump: (id: string) => void;
}) {
  const mount = useRef<HTMLDivElement>(null),
    player = useRef<Player>(),
    ready = useRef(false),
    target = useRef(seek);
  const [position, setPosition] = useState(seek.seconds),
    [duration, setDuration] = useState(book.totalSeconds || 0);
  const [playing, setPlaying] = useState(false),
    [speed, setSpeed] = useState(1),
    [error, setError] = useState('');
  useEffect(() => {
    target.current = seek;
    setPosition(seek.seconds);
    if (ready.current) {
      player.current?.seekTo(seek.seconds, true);
      player.current?.playVideo();
    }
  }, [seek]);
  useEffect(() => {
    let active = true,
      embedFailed = false,
      timer = 0;
    const deadline = window.setTimeout(() => {
      if (active && !ready.current) setError('播放器连接超时');
    }, 22000);
    loadPlayer()
      .then((api) => {
        if (!active || !mount.current) return;
        const el = document.createElement('div');
        mount.current.replaceChildren(el);
        player.current = new api.Player(el, {
          width: 240,
          height: 200,
          videoId: book.youtubeVideoId,
          playerVars: {
            playsinline: 1,
            origin: window.location.origin,
            start: Math.floor(target.current.seconds)
          },
          events: {
            onReady: ({ target: p }: { target: Player }) => {
              if (!active || embedFailed) return;
              ready.current = true;
              setError('');
              p.seekTo(target.current.seconds, true);
              p.playVideo();
              timer = window.setInterval(() => {
                setPosition(p.getCurrentTime() || 0);
                setDuration(p.getDuration() || book.totalSeconds || 0);
                setPlaying(p.getPlayerState() === 1);
                setSpeed(p.getPlaybackRate() || 1);
              }, 350);
            },
            onError: () => {
              if (!active) return;
              embedFailed = true;
              clearInterval(timer);
              clearTimeout(deadline);
              ready.current = false;
              setPlaying(false);
              setPosition(target.current.seconds);
              setError('当前视频无法嵌入播放');
            }
          }
        });
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
      ready.current = false;
      clearTimeout(deadline);
      clearInterval(timer);
      player.current?.destroy();
      player.current = undefined;
    };
  }, [book.youtubeVideoId, book.totalSeconds]);
  return (
    <aside className="audio-dock" aria-label="YouTube 原声">
      <div className="yt-frame" hidden={!!error} ref={mount} />
      <button
        className="audio-play-btn"
        aria-label={playing ? '暂停' : '播放'}
        onClick={() => (playing ? player.current?.pauseVideo() : player.current?.playVideo())}
      >
        {playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
      <div className="audio-meta">
        <div className="audio-title">
          {error ? (
            <a
              href={'https://www.youtube.com/watch?v=' + book.youtubeVideoId + '&t=' + Math.floor(position)}
              target="_blank"
              rel="noreferrer"
            >
              {error} · 打开原视频 ↗
            </a>
          ) : (
            book.title
          )}
        </div>
        <input
          aria-label="播放位置"
          type="range"
          min={0}
          max={Math.max(duration, position, 1)}
          value={position}
          step=".25"
          onChange={(e) => {
            const s = Number(e.target.value);
            target.current = { seconds: s };
            setPosition(s);
            if (ready.current) player.current?.seekTo(s, true);
          }}
        />
      </div>
      <span className="audio-time">
        {clock(position)} / {clock(duration)}
      </span>
      <button
        className="margin-action"
        aria-label="切换播放速度"
        onClick={() => player.current?.setPlaybackRate(speed === 1 ? 1.25 : speed === 1.25 ? 1.5 : 1)}
      >
        {speed}×
      </button>
      <button
        className="margin-action"
        onClick={() => {
          const blocks = book.chapters.flatMap((c) => c.blocks);
          const b = blocks.filter((b) => (b.seconds ?? Infinity) <= position).at(-1) || blocks[0];
          if (b) jump(b.id);
        }}
      >
        定位原文
      </button>
      <button className="margin-action" aria-label="关闭原声" onClick={onClose}>
        <X size={14} />
      </button>
    </aside>
  );
}
