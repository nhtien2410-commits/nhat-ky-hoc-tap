import React, { useEffect, useRef, useState } from 'react';
import { emitCatPet, subscribeCatPet } from '../services/catPetBus';
import '../styles/cat-pet.css';

export default function CursorCatPet({ enabled = true }) {
  const containerRef = useRef(null);
  const bubbleTimerRef = useRef(null);
  const moodTimerRef = useRef(null);

  const [isTouch, setIsTouch] = useState(false);
  const [facingLeft, setFacingLeft] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [mood, setMood] = useState('idle'); // 'idle' | 'happy' | 'encourage' | 'wave' | 'focus'
  const [isFocusing, setIsFocusing] = useState(false);
  const [speech, setSpeech] = useState(null);
  const [bubbleFlipLeft, setBubbleFlipLeft] = useState(true);
  const [bubbleBelow, setBubbleBelow] = useState(false);

  // Detect coarse pointer (mobile/tablet touch)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(pointer: coarse)');
    const update = () => setIsTouch(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  // Subscribe to cute reaction events across the app
  useEffect(() => {
    if (!enabled) return undefined;

    const unsub = subscribeCatPet((event) => {
      if (typeof event.focusActive === 'boolean') {
        setIsFocusing(event.focusActive);
      }
      setSpeech(event.message);
      setMood(event.mood || 'happy');

      if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current);
      if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);

      moodTimerRef.current = window.setTimeout(() => {
        setMood('idle');
      }, 2200);

      bubbleTimerRef.current = window.setTimeout(() => {
        setSpeech(null);
      }, 4200);
    });

    // Friendly greeting shortly after visiting the web app
    const greetTimer = window.setTimeout(() => {
      emitCatPet('welcome');
    }, 900);

    return () => {
      unsub();
      setIsFocusing(false);
      window.clearTimeout(greetTimer);
      if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current);
      if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
    };
  }, [enabled]);

  // Smooth 60fps cursor-following loop (desktop pointer)
  useEffect(() => {
    if (!enabled || isTouch) return undefined;

    const reducedMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const startX = Math.max(80, window.innerWidth - 140);
    const startY = Math.max(120, window.innerHeight - 140);

    const pos = { x: startX, y: startY };
    const target = { x: startX, y: startY };
    let lastMoveTime = 0;
    let currentFacingLeft = false;
    let currentMoving = false;
    let currentFlipLeft = true;
    let currentBelow = false;
    let animId = null;

    const applyTransform = (x, y) => {
      if (containerRef.current) {
        containerRef.current.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      }
    };
    applyTransform(pos.x, pos.y);

    const handlePointerMove = (e) => {
      if (e.pointerType === 'touch') return;
      // Sit gently to the bottom-right of the cursor so it never blocks clicking
      const offsetX = 28;
      const offsetY = 20;
      const clampedX = Math.min(window.innerWidth - 70, Math.max(12, e.clientX + offsetX));
      const clampedY = Math.min(window.innerHeight - 70, Math.max(12, e.clientY + offsetY));

      target.x = clampedX;
      target.y = clampedY;
      lastMoveTime = performance.now();

      // Keep speech bubble safely inside viewport edges
      const shouldFlipLeft = clampedX > window.innerWidth - 290;
      if (shouldFlipLeft !== currentFlipLeft) {
        currentFlipLeft = shouldFlipLeft;
        setBubbleFlipLeft(shouldFlipLeft);
      }
      const shouldGoBelow = clampedY < 96;
      if (shouldGoBelow !== currentBelow) {
        currentBelow = shouldGoBelow;
        setBubbleBelow(shouldGoBelow);
      }
    };

    const tick = () => {
      animId = requestAnimationFrame(tick);

      const dx = target.x - pos.x;
      const dy = target.y - pos.y;
      const dist = Math.hypot(dx, dy);

      const ease = reducedMotion ? 0.35 : 0.11;
      if (dist > 0.25) {
        pos.x += dx * ease;
        pos.y += dy * ease;
        applyTransform(pos.x, pos.y);
      }

      if (Math.abs(dx) > 1.8) {
        const nextLeft = dx < 0;
        if (nextLeft !== currentFacingLeft) {
          currentFacingLeft = nextLeft;
          setFacingLeft(nextLeft);
        }
      }

      const now = performance.now();
      const movingNow = dist > 4.5 && now - lastMoveTime < 350;
      if (movingNow !== currentMoving) {
        currentMoving = movingNow;
        setIsMoving(movingNow);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    animId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      if (animId) cancelAnimationFrame(animId);
    };
  }, [enabled, isTouch]);

  if (!enabled) return null;

  const isHappy = mood === 'happy';
  const isEncourage = mood === 'encourage';
  const isFocusMood = mood === 'focus';

  return (
    <div
      ref={containerRef}
      className={`cat-pet-root ${isTouch ? 'is-docked' : ''}`}
      aria-hidden={!speech}
    >
      {/* Cute Floating Speech Bubble */}
      {speech && (
        <div
          role="status"
          aria-live="polite"
          className={`cat-pet-bubble ${bubbleFlipLeft || isTouch ? 'align-right' : 'align-left'} ${
            bubbleBelow && !isTouch ? 'place-below' : 'place-above'
          } ${isHappy ? 'mood-happy' : isEncourage ? 'mood-encourage' : isFocusMood ? 'mood-focus' : ''}`}
        >
          <span>{speech}</span>
        </div>
      )}

      {/* Sparkle hearts when celebrating */}
      {isHappy && (
        <div className="cat-pet-sparkles" aria-hidden="true">
          <span className="cat-sparkle s1">✦</span>
          <span className="cat-sparkle s2">♥</span>
          <span className="cat-sparkle s3">✦</span>
        </div>
      )}

      {/* 3D Clay-Shaded Cute Kitty SVG */}
      <div
        className={`cat-pet-body-wrap ${isMoving ? 'is-walking' : 'is-idle'} ${
          isFocusing ? 'is-focusing' : ''
        } mood-${mood}`}
      >
        <div className={`cat-pet-flip ${facingLeft ? 'facing-left' : ''}`}>
          <svg
            viewBox="0 0 92 92"
            width="58"
            height="58"
            className="cat-pet-svg"
            aria-hidden="true"
          >
            <defs>
              {/* Soft 3D clay fur gradient */}
              <radialGradient id="catFurGrad" cx="38%" cy="30%" r="72%">
                <stop offset="0%" stopColor="#fff7ed" />
                <stop offset="55%" stopColor="#fed7aa" />
                <stop offset="100%" stopColor="#fb923c" />
              </radialGradient>
              <radialGradient id="catBellyGrad" cx="50%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="100%" stopColor="#ffedd5" />
              </radialGradient>
              <linearGradient id="catCollarGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#14b8a6" />
                <stop offset="100%" stopColor="#7c3aed" />
              </linearGradient>
              <filter id="catSoftShadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="4" stdDeviation="3" floodColor="#0f172a" floodOpacity="0.24" />
              </filter>
            </defs>

            {/* Ground shadow */}
            <ellipse cx="46" cy="83" rx="22" ry="5.5" fill="rgba(15, 23, 42, 0.22)" />

            <g filter="url(#catSoftShadow)">
              {/* Wagging Tail */}
              <path
                className="cat-tail"
                d="M 22 65 C 8 62, 7 42, 17 37 C 22 34, 24 41, 19 45 C 15 48, 17 57, 25 59"
                fill="none"
                stroke="#f97316"
                strokeWidth="7.5"
                strokeLinecap="round"
              />

              {/* Cute Chubby Body */}
              <ellipse cx="46" cy="61" rx="21" ry="18" fill="url(#catFurGrad)" />
              <ellipse cx="48" cy="64" rx="12" ry="11" fill="url(#catBellyGrad)" />

              {/* Walking / Idle Paws */}
              <ellipse className="cat-paw paw-left" cx="35" cy="76" rx="6.5" ry="5" fill="#fff7ed" stroke="#fdba74" strokeWidth="1.5" />
              <ellipse className="cat-paw paw-right" cx="57" cy="76" rx="6.5" ry="5" fill="#fff7ed" stroke="#fdba74" strokeWidth="1.5" />

              {/* Teal-Violet Study Collar + Golden Bell */}
              <path
                d="M 30 50 Q 46 57 62 50"
                fill="none"
                stroke="url(#catCollarGrad)"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <circle cx="46" cy="55.5" r="4.2" fill="#fbbf24" stroke="#b45309" strokeWidth="1.2" />
              <circle cx="45" cy="54.5" r="1.2" fill="#fef3c7" />

              {/* Left & Right Pointy Ears */}
              <path d="M 24 31 L 20 11 L 39 20 Z" fill="url(#catFurGrad)" stroke="#fb923c" strokeWidth="1.4" strokeLinejoin="round" />
              <path d="M 25 27 L 23.5 16 L 34 21 Z" fill="#fda4af" />

              <path d="M 68 31 L 72 11 L 53 20 Z" fill="url(#catFurGrad)" stroke="#fb923c" strokeWidth="1.4" strokeLinejoin="round" />
              <path d="M 67 27 L 68.5 16 L 58 21 Z" fill="#fda4af" />

              {/* Round 3D Clay Head */}
              <ellipse cx="46" cy="35" rx="23" ry="19.5" fill="url(#catFurGrad)" />

              {/* Cute Forehead Tabby Stripes */}
              <path d="M 46 16.5 L 46 22.5" stroke="#ea580c" strokeWidth="2.6" strokeLinecap="round" opacity="0.65" />
              <path d="M 40 17.5 L 41.5 22.5" stroke="#ea580c" strokeWidth="2.2" strokeLinecap="round" opacity="0.55" />
              <path d="M 52 17.5 L 50.5 22.5" stroke="#ea580c" strokeWidth="2.2" strokeLinecap="round" opacity="0.55" />

              {/* Rosy Cheeks */}
              <ellipse cx="30.5" cy="40" rx="4.5" ry="2.8" fill="#fb7185" opacity="0.55" />
              <ellipse cx="61.5" cy="40" rx="4.5" ry="2.8" fill="#fb7185" opacity="0.55" />

              {/* Eyes (Happy ^ ^ vs Cute Blinking Glossy Eyes) */}
              {isHappy ? (
                <g stroke="#1e293b" strokeWidth="2.8" strokeLinecap="round" fill="none">
                  <path d="M 33 35 Q 37 29.5 41 35" />
                  <path d="M 51 35 Q 55 29.5 59 35" />
                </g>
              ) : (
                <g className="cat-eyes">
                  <ellipse cx="37" cy="34.5" rx="4.2" ry="4.6" fill="#0f172a" />
                  <circle cx="38.5" cy="33" r="1.5" fill="#ffffff" />
                  <circle cx="35.6" cy="36.2" r="0.8" fill="#5eead4" />

                  <ellipse cx="55" cy="34.5" rx="4.2" ry="4.6" fill="#0f172a" />
                  <circle cx="56.5" cy="33" r="1.5" fill="#ffffff" />
                  <circle cx="53.6" cy="36.2" r="0.8" fill="#5eead4" />
                </g>
              )}

              {/* Cute Round Study Glasses while Pomodoro focus session is active */}
              {isFocusing && (
                <g className="cat-study-glasses" aria-hidden="true">
                  <circle cx="37" cy="34.5" r="7.2" fill="rgba(45, 212, 191, 0.16)" stroke="#0f766e" strokeWidth="2.1" />
                  <circle cx="55" cy="34.5" r="7.2" fill="rgba(45, 212, 191, 0.16)" stroke="#0f766e" strokeWidth="2.1" />
                  <path d="M 44.2 34.5 Q 46 32.8 47.8 34.5" fill="none" stroke="#0f766e" strokeWidth="2" strokeLinecap="round" />
                  <line x1="25" y1="32.5" x2="29.8" y2="33.8" stroke="#0f766e" strokeWidth="1.9" strokeLinecap="round" />
                  <line x1="67" y1="32.5" x2="62.2" y2="33.8" stroke="#0f766e" strokeWidth="1.9" strokeLinecap="round" />
                  <path d="M 33.2 31.2 L 35.6 29.5" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" opacity="0.85" />
                  <path d="M 51.2 31.2 L 53.6 29.5" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" opacity="0.85" />
                </g>
              )}

              {/* Cute Pink Nose & :3 Mouth */}
              <polygon points="44,38.5 48,38.5 46,41" fill="#fb7185" />
              <path
                d="M 41.5 42.5 Q 44 45 46 42.2 Q 48 45 50.5 42.5"
                fill="none"
                stroke="#7c2d12"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Cute Whiskers */}
              <g stroke="#9a3412" strokeWidth="1.3" strokeLinecap="round" opacity="0.55">
                <line x1="20" y1="36.5" x2="27" y2="37.5" />
                <line x1="20.5" y1="41" x2="27.5" y2="40.5" />
                <line x1="72" y1="36.5" x2="65" y2="37.5" />
                <line x1="71.5" y1="41" x2="64.5" y2="40.5" />
              </g>
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
}
