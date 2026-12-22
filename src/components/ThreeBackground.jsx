import React, { useEffect, useRef } from 'react';
import { BackgroundScene } from '../three/BackgroundScene';

function ThreeBackground({ theme, activeTab = 'diary', isPaused }) {
  const canvasRef = useRef(null);
  const sceneInstanceRef = useRef(null);

  useEffect(() => {
    if (!canvasRef.current) return;

    try {
      sceneInstanceRef.current = new BackgroundScene(canvasRef.current, theme, activeTab);
      sceneInstanceRef.current.applyTabAndThemePalette();
      console.log('Three.js ambient scene initialized successfully');
    } catch (err) {
      console.warn('Three.js background initialization failed gracefully:', err);
    }

    return () => {
      if (sceneInstanceRef.current) {
        sceneInstanceRef.current.destroy();
        sceneInstanceRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (sceneInstanceRef.current) {
      sceneInstanceRef.current.setTheme(theme);
    }
  }, [theme]);

  useEffect(() => {
    if (sceneInstanceRef.current) {
      sceneInstanceRef.current.setActiveTab(activeTab);
    }
  }, [activeTab]);

  useEffect(() => {
    if (sceneInstanceRef.current) {
      if (isPaused) {
        sceneInstanceRef.current.pause();
      } else {
        sceneInstanceRef.current.resume();
      }
    }
  }, [isPaused]);

  return (
    <canvas
      ref={canvasRef}
      className="threejs-ambient-canvas"
      aria-hidden="true"
    />
  );
}

export default React.memo(ThreeBackground);
