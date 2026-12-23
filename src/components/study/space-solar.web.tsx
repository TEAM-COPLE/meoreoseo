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
  buildSpaceSolarHtml,
  type SpaceCameraMode,
  type SpaceShuttlePreset,
  type SpaceSolarState,
} from './space-solar-html';

export type SpaceSolarHandle = {
  zoomIn: () => void;
  zoomOut: () => void;
  focusMode: (mode: SpaceCameraMode) => void;
  setShuttlePreset: (preset: SpaceShuttlePreset) => void;
};

type Props = {
  state: SpaceSolarState;
  height?: number;
  onInteractChange?: (interacting: boolean) => void;
};

let cachedShuttleModelPromise: Promise<ArrayBuffer | null> | null = null;

function fetchWebShuttleModel(): Promise<ArrayBuffer | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return Promise.resolve(null);
  }
  if (!cachedShuttleModelPromise) {
    cachedShuttleModelPromise = fetch('/models/space-shuttle.glb')
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);
  }
  return cachedShuttleModelPromise;
}

/**
 * 웹용 iframe + 순수 WebGL 3D 태양계 & Discovery 우주왕복선 뷰.
 */
export const SpaceSolar = forwardRef<SpaceSolarHandle, Props>(function SpaceSolar(
  { state, height, onInteractChange },
  ref,
) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialStateRef = useRef(state);
  const latestStateRef = useRef(state);
  const lastSentSigRef = useRef('');
  const modelSentRef = useRef(false);

  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  const html = useMemo(() => buildSpaceSolarHtml(initialStateRef.current), []);

  const sendModelToIframe = useCallback(() => {
    if (modelSentRef.current) return;
    fetchWebShuttleModel().then((buf) => {
      if (!buf || modelSentRef.current) return;
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      modelSentRef.current = true;
      const copy = buf.slice(0);
      win.postMessage({ type: 'model', buffer: copy }, '*', [copy]);
    });
  }, []);

  const postUpdate = useCallback((target: SpaceSolarState, force = false) => {
    const quantizedProgress = Math.round(target.progress * 20000) / 20000;
    const sig = `${target.origin}:${target.destination}:${target.arrived ? 1 : 0}:${target.running ? 1 : 0}:${target.cameraMode}:${quantizedProgress}`;
    if (!force && sig === lastSentSigRef.current) return;
    lastSentSigRef.current = sig;
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'update', state: { ...target, progress: quantizedProgress } },
      '*',
    );
  }, []);

  useImperativeHandle(ref, () => ({
    zoomIn: () => {
      iframeRef.current?.contentWindow?.postMessage({ type: 'zoom', factor: 0.65 }, '*');
    },
    zoomOut: () => {
      iframeRef.current?.contentWindow?.postMessage({ type: 'zoom', factor: 1.54 }, '*');
    },
    focusMode: (mode: SpaceCameraMode) => {
      iframeRef.current?.contentWindow?.postMessage({ type: 'reset', mode }, '*');
    },
    setShuttlePreset: (preset: SpaceShuttlePreset) => {
      iframeRef.current?.contentWindow?.postMessage({ type: 'preset', preset }, '*');
    },
  }));

  useEffect(() => {
    postUpdate(state);
  }, [postUpdate, state]);

  return (
    <View
      style={[styles.container, height !== undefined ? { height } : styles.fill]}
      onPointerDown={() => onInteractChange?.(true)}
      onPointerUp={() => onInteractChange?.(false)}
      onPointerCancel={() => onInteractChange?.(false)}>
      <iframe
        ref={iframeRef}
        title="태양계 3D 우주선 항해"
        sandbox="allow-scripts"
        srcDoc={html}
        onLoad={() => {
          modelSentRef.current = false;
          postUpdate(latestStateRef.current, true);
          sendModelToIframe();
        }}
        style={{
          width: '100%',
          height: '100%',
          border: 'none',
          display: 'block',
          backgroundColor: '#02040A',
        }}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: '#02040A',
    overflow: 'hidden',
  },
  fill: {
    flex: 1,
  },
});
