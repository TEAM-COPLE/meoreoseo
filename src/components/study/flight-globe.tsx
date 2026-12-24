import { Asset } from 'expo-asset';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  type ComponentType,
  type Ref,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewProps } from 'react-native-webview';

import {
  buildFlightGlobeHtml,
  safeJsonForScript,
  type FlightCameraPreset,
  type FlightGlobeState,
} from './flight-globe-html';

type WebViewRef = {
  injectJavaScript: (script: string) => void;
};

const NativeWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebViewRef> }>;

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

const DEFAULT_NATIVE_MODEL_URL = 'https://meoreoseo.vercel.app/models/boeing-777.glb';
// Expo Metro 기본 assetExts(.db)로 번들링되는 Boeing 777-300ER GLB 바이너리 (별도 metro.config 불필요)
const NATIVE_MODEL_ASSET = require('@/assets/models/boeing-777.db');
const BASE64_CHUNK_SIZE = 192 * 1024;

let cachedNativeModelBase64Promise: Promise<string | null> | null = null;

function loadNativeModelBase64(): Promise<string | null> {
  if (!cachedNativeModelBase64Promise) {
    cachedNativeModelBase64Promise = (async () => {
      try {
        const asset = Asset.fromModule(NATIVE_MODEL_ASSET);
        await asset.downloadAsync();
        const uri = asset.localUri ?? asset.uri;
        if (!uri) return null;
        return await new Promise<string | null>((resolve) => {
          const xhr = new XMLHttpRequest();
          xhr.open('GET', uri, true);
          xhr.responseType = 'blob';
          xhr.onload = () => {
            const blob = xhr.response as Blob | null;
            if (!blob) {
              resolve(null);
              return;
            }
            const reader = new FileReader();
            reader.onloadend = () => {
              const raw = typeof reader.result === 'string' ? reader.result : '';
              const comma = raw.indexOf(',');
              resolve(comma >= 0 ? raw.slice(comma + 1) : null);
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
          };
          xhr.onerror = () => resolve(null);
          xhr.send();
        });
      } catch {
        return null;
      }
    })();
  }
  return cachedNativeModelBase64Promise;
}

/**
 * 네이티브(iOS · Android)용 WebView + Globe.gl 3D 지구본 뷰.
 * HTML은 최초 1회만 로드하고, 이후 경과 시간·노선 변경은 이스케이프된 injectJavaScript로 반영한다.
 * Boeing 777-300ER GLB 모델은 앱 내 번들 에셋에서 Base64 청크로 직접 주입해 오프라인에서도 즉시 렌더링된다.
 */
export const FlightGlobe = forwardRef<FlightGlobeHandle, Props>(function FlightGlobe(
  { state, height, onInteractChange },
  ref,
) {
  const webViewRef = useRef<WebViewRef>(null);
  const webViewReadyRef = useRef(false);
  const modelSentRef = useRef(false);
  const initialStateRef = useRef({
    ...state,
    modelUrl: state.modelUrl ?? DEFAULT_NATIVE_MODEL_URL,
  });
  const latestStateRef = useRef({
    ...state,
    modelUrl: state.modelUrl ?? DEFAULT_NATIVE_MODEL_URL,
  });
  const lastSentSigRef = useRef('');
  latestStateRef.current = {
    ...state,
    modelUrl: state.modelUrl ?? DEFAULT_NATIVE_MODEL_URL,
  };

  const html = useMemo(() => buildFlightGlobeHtml(initialStateRef.current), []);

  const injectBundledModel = useCallback(() => {
    if (modelSentRef.current || !webViewReadyRef.current) return;
    modelSentRef.current = true;
    loadNativeModelBase64().then((b64) => {
      if (!b64 || !webViewRef.current) {
        modelSentRef.current = false;
        return;
      }
      webViewRef.current.injectJavaScript(
        'window.resetPlaneModelChunks && window.resetPlaneModelChunks(); true;',
      );
      for (let i = 0; i < b64.length; i += BASE64_CHUNK_SIZE) {
        const piece = b64.slice(i, i + BASE64_CHUNK_SIZE);
        webViewRef.current.injectJavaScript(
          `window.appendPlaneModelChunk && window.appendPlaneModelChunk(${JSON.stringify(piece)}); true;`,
        );
      }
      webViewRef.current.injectJavaScript(
        'window.finishPlaneModelChunks && window.finishPlaneModelChunks(); true;',
      );
    });
  }, []);

  const pushState = useCallback((target: FlightGlobeState, force = false) => {
    const quantizedProgress = Math.round(target.progress * 20000) / 20000;
    const quantizedPhaseProgress = Math.round((target.phaseProgress ?? 0) * 1000) / 1000;
    const mapStyle = target.mapStyle ?? 'dark';
    const viewMode = target.viewMode ?? 'globe';
    const phase = target.phase ?? 'cruise';
    const modelUrl = target.modelUrl ?? DEFAULT_NATIVE_MODEL_URL;
    const sig = `${target.routeId}:${target.arrived ? 1 : 0}:${target.running ? 1 : 0}:${mapStyle}:${viewMode}:${phase}:${quantizedPhaseProgress}:${quantizedProgress}`;
    if (!force && sig === lastSentSigRef.current) return;
    lastSentSigRef.current = sig;
    const payload = safeJsonForScript({
      ...target,
      modelUrl,
      progress: quantizedProgress,
      phaseProgress: quantizedPhaseProgress,
    });
    webViewRef.current?.injectJavaScript(
      `window.updateFlight && window.updateFlight(${payload}); true;`,
    );
  }, []);

  useImperativeHandle(ref, () => ({
    zoomIn: () => {
      webViewRef.current?.injectJavaScript('window.zoomGlobe && window.zoomGlobe(0.72); true;');
    },
    zoomOut: () => {
      webViewRef.current?.injectJavaScript('window.zoomGlobe && window.zoomGlobe(1.38); true;');
    },
    reset: () => {
      webViewRef.current?.injectJavaScript('window.resetGlobe && window.resetGlobe(); true;');
    },
    setCameraPreset: (preset) => {
      const safe = safeJsonForScript(preset);
      webViewRef.current?.injectJavaScript(
        `window.setPlanePreset && window.setPlanePreset(${safe}); true;`,
      );
    },
  }));

  useEffect(() => {
    pushState(state);
    if (state.viewMode === 'plane3d') {
      injectBundledModel();
    }
  }, [injectBundledModel, pushState, state]);

  return (
    <View
      style={[styles.container, height !== undefined ? { height } : styles.fill]}
      onTouchStart={() => onInteractChange?.(true)}
      onTouchEnd={() => onInteractChange?.(false)}
      onTouchCancel={() => onInteractChange?.(false)}>
      <NativeWebView
        ref={webViewRef}
        originWhitelist={['about:blank']}
        onShouldStartLoadWithRequest={(request) =>
          request.url === 'about:blank' || request.url.startsWith('about:')
        }
        onLoadEnd={() => {
          webViewReadyRef.current = true;
          modelSentRef.current = false;
          pushState(latestStateRef.current, true);
          if (latestStateRef.current.viewMode === 'plane3d') {
            injectBundledModel();
          }
        }}
        source={{ html }}
        style={styles.webview}
        javaScriptEnabled
        javaScriptCanOpenWindowsAutomatically={false}
        domStorageEnabled={false}
        allowFileAccess={false}
        allowFileAccessFromFileURLs={false}
        allowUniversalAccessFromFileURLs={false}
        mixedContentMode="never"
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        nestedScrollEnabled
        androidLayerType="hardware"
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
  webview: {
    flex: 1,
    backgroundColor: '#060911',
  },
});
