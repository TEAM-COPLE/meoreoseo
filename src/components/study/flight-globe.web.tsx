import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { StyleSheet, View } from 'react-native';

import {
  buildFlightGlobeHtml,
  type FlightCameraPreset,
  type FlightGlobeState,
} from './flight-globe-html';

export type FlightGlobeHandle = {
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
  setCameraPreset: (preset: FlightCameraPreset) => void;
};

type Props = {
  state: FlightGlobeState;
  height?: number;
  onInteractChange?: (interacting: boolean) => void;
};

let cachedModelPromise: Promise<ArrayBuffer | null> | null = null;

function fetchWebModelBuffer(): Promise<ArrayBuffer | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return Promise.resolve(null);
  }
  if (!cachedModelPromise) {
    cachedModelPromise = fetch('/models/boeing-777.glb')
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);
  }
  return cachedModelPromise;
}

/**
 * 웹용 iframe + Globe.gl 3D 지구본 뷰.
 * sandbox="allow-scripts" 로 부모 오리진(localStorage 토큰 등)과 완전히 격리하고,
 * postMessage로 실시간 비행 진행률과 줌 조작, 그리고 동일 오리진에서 받은 GLB 모델을 전달한다.
 */
export const FlightGlobe = forwardRef<FlightGlobeHandle, Props>(function FlightGlobe(
  { state, height, onInteractChange },
  ref,
) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialStateRef = useRef(state);
  const latestStateRef = useRef(state);
  const lastSentSigRef = useRef('');
  const modelSentRef = useRef(false);
  latestStateRef.current = state;

  const html = useMemo(() => buildFlightGlobeHtml(initialStateRef.current), []);

  const sendModelToIframe = useCallback(() => {
    if (modelSentRef.current) return;
    fetchWebModelBuffer().then((buf) => {
      if (!buf || modelSentRef.current) return;
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      modelSentRef.current = true;
      const copy = buf.slice(0);
      win.postMessage({ type: 'model', buffer: copy }, '*', [copy]);
    });
  }, []);

  const postUpdate = useCallback((target: FlightGlobeState, force = false) => {
    const quantizedProgress = Math.round(target.progress * 20000) / 20000;
    const quantizedPhaseProgress = Math.round((target.phaseProgress ?? 0) * 1000) / 1000;
    const mapStyle = target.mapStyle ?? 'dark';
    const viewMode = target.viewMode ?? 'globe';
    const phase = target.phase ?? 'cruise';
    const sig = `${target.routeId}:${target.arrived ? 1 : 0}:${target.running ? 1 : 0}:${mapStyle}:${viewMode}:${phase}:${quantizedPhaseProgress}:${quantizedProgress}`;
    if (!force && sig === lastSentSigRef.current) return;
    lastSentSigRef.current = sig;
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: 'update',
        state: {
          ...target,
          progress: quantizedProgress,
          phaseProgress: quantizedPhaseProgress,
        },
      },
      '*',
    );
  }, []);

  useImperativeHandle(ref, () => ({
    zoomIn: () => {
      iframeRef.current?.contentWindow?.postMessage({ type: 'zoom', factor: 0.72 }, '*');
    },
    zoomOut: () => {
      iframeRef.current?.contentWindow?.postMessage({ type: 'zoom', factor: 1.38 }, '*');
    },
    reset: () => {
      iframeRef.current?.contentWindow?.postMessage({ type: 'reset' }, '*');
    },
    setCameraPreset: (preset) => {
      iframeRef.current?.contentWindow?.postMessage({ type: 'preset', preset }, '*');
    },
  }));

  useEffect(() => {
    postUpdate(state);
    if (state.viewMode === 'plane3d') {
      sendModelToIframe();
    }
  }, [postUpdate, sendModelToIframe, state]);

  return (
    <View
      style={[styles.container, height !== undefined ? { height } : styles.fill]}
      onPointerDown={() => onInteractChange?.(true)}
      onPointerUp={() => onInteractChange?.(false)}
      onPointerCancel={() => onInteractChange?.(false)}>
      <iframe
        ref={iframeRef}
        title="비행 경로 3D 지구본"
        sandbox="allow-scripts"
        srcDoc={html}
        onLoad={() => {
          modelSentRef.current = false;
          postUpdate(latestStateRef.current, true);
          if (latestStateRef.current.viewMode === 'plane3d') {
            sendModelToIframe();
          }
        }}
        style={{
          width: '100%',
          height: '100%',
          border: 'none',
          display: 'block',
          backgroundColor: '#060911',
        }}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: '#060911',
    overflow: 'hidden',
  },
  fill: {
    flex: 1,
  },
});
