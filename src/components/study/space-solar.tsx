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

import { safeJsonForScript } from './flight-globe-html';
import {
  buildSpaceSolarHtml,
  type SpaceCameraMode,
  type SpaceShuttlePreset,
  type SpaceSolarState,
} from './space-solar-html';

type WebViewRef = {
  injectJavaScript: (script: string) => void;
};

const NativeWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebViewRef> }>;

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

const DEFAULT_NATIVE_SHUTTLE_URL = 'https://meoreoseo.vercel.app/models/space-shuttle.glb';
// Expo Metro 기본 assetExts(.db)로 번들링되는 Discovery OV-103 GLB 바이너리
const NATIVE_SHUTTLE_ASSET = require('@/assets/models/space-shuttle.db');
const BASE64_CHUNK_SIZE = 192 * 1024;

let cachedShuttleBase64Promise: Promise<string | null> | null = null;

function loadNativeShuttleBase64(): Promise<string | null> {
  if (!cachedShuttleBase64Promise) {
    cachedShuttleBase64Promise = (async () => {
      try {
        const asset = Asset.fromModule(NATIVE_SHUTTLE_ASSET);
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
  return cachedShuttleBase64Promise;
}

/**
 * 네이티브(iOS · Android)용 WebView + 순수 WebGL 3D 태양계 & Discovery 우주왕복선 뷰.
 */
export const SpaceSolar = forwardRef<SpaceSolarHandle, Props>(function SpaceSolar(
  { state, height, onInteractChange },
  ref,
) {
  const webViewRef = useRef<WebViewRef>(null);
  const webViewReadyRef = useRef(false);
  const modelSentRef = useRef(false);
  const initialStateRef = useRef({
    ...state,
    modelUrl: state.modelUrl ?? DEFAULT_NATIVE_SHUTTLE_URL,
  });
  const latestStateRef = useRef({
    ...state,
    modelUrl: state.modelUrl ?? DEFAULT_NATIVE_SHUTTLE_URL,
  });
  const lastSentSigRef = useRef('');

  useEffect(() => {
    latestStateRef.current = {
      ...state,
      modelUrl: state.modelUrl ?? DEFAULT_NATIVE_SHUTTLE_URL,
    };
  }, [state]);

  const html = useMemo(() => buildSpaceSolarHtml(initialStateRef.current), []);

  const injectBundledShuttle = useCallback(() => {
    if (modelSentRef.current || !webViewReadyRef.current) return;
    modelSentRef.current = true;
    loadNativeShuttleBase64().then((b64) => {
      if (!b64 || !webViewRef.current) {
        modelSentRef.current = false;
        return;
      }
      webViewRef.current.injectJavaScript(
        'window.resetSpaceModelChunks && window.resetSpaceModelChunks(); true;',
      );
      for (let i = 0; i < b64.length; i += BASE64_CHUNK_SIZE) {
        const piece = b64.slice(i, i + BASE64_CHUNK_SIZE);
        webViewRef.current.injectJavaScript(
          `window.appendSpaceModelChunk && window.appendSpaceModelChunk(${JSON.stringify(piece)}); true;`,
        );
      }
      webViewRef.current.injectJavaScript(
        'window.finishSpaceModelChunks && window.finishSpaceModelChunks(); true;',
      );
    });
  }, []);

  const pushState = useCallback((target: SpaceSolarState, force = false) => {
    const quantizedProgress = Math.round(target.progress * 20000) / 20000;
    const modelUrl = target.modelUrl ?? DEFAULT_NATIVE_SHUTTLE_URL;
    const sig = `${target.origin}:${target.destination}:${target.arrived ? 1 : 0}:${target.running ? 1 : 0}:${target.cameraMode}:${quantizedProgress}`;
    if (!force && sig === lastSentSigRef.current) return;
    lastSentSigRef.current = sig;
    const payload = safeJsonForScript({ ...target, modelUrl, progress: quantizedProgress });
    webViewRef.current?.injectJavaScript(
      `window.updateSpace && window.updateSpace(${payload}); true;`,
    );
  }, []);

  useImperativeHandle(ref, () => ({
    zoomIn: () => {
      webViewRef.current?.injectJavaScript('window.zoomSpace && window.zoomSpace(0.65); true;');
    },
    zoomOut: () => {
      webViewRef.current?.injectJavaScript('window.zoomSpace && window.zoomSpace(1.54); true;');
    },
    focusMode: (mode: SpaceCameraMode) => {
      const m = safeJsonForScript(mode);
      webViewRef.current?.injectJavaScript(
        `window.resetSpaceCamera && window.resetSpaceCamera(${m}); true;`,
      );
    },
    setShuttlePreset: (preset: SpaceShuttlePreset) => {
      const p = safeJsonForScript(preset);
      webViewRef.current?.injectJavaScript(
        `window.setShuttlePreset && window.setShuttlePreset(${p}); true;`,
      );
    },
  }));

  useEffect(() => {
    pushState(state);
  }, [pushState, state]);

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
          injectBundledShuttle();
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
    backgroundColor: '#02040A',
    overflow: 'hidden',
  },
  fill: {
    flex: 1,
  },
  webview: {
    flex: 1,
    backgroundColor: '#02040A',
  },
});
