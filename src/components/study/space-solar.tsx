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
};

type Props = {
  state: SpaceSolarState;
  height?: number;
  onInteractChange?: (interacting: boolean) => void;
};

/**
 * 네이티브(iOS · Android)용 WebView + Three.js 3D 태양계 뷰.
 */
export const SpaceSolar = forwardRef<SpaceSolarHandle, Props>(function SpaceSolar(
  { state, height, onInteractChange },
  ref,
) {
  const webViewRef = useRef<WebViewRef>(null);
  const initialStateRef = useRef(state);
  const latestStateRef = useRef(state);
  const lastSentSigRef = useRef('');

  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  const html = useMemo(() => buildSpaceSolarHtml(initialStateRef.current), []);

  const pushState = useCallback((target: SpaceSolarState, force = false) => {
    const quantizedProgress = Math.round(target.progress * 2000) / 2000;
    const sig = `${target.origin}:${target.destination}:${target.arrived ? 1 : 0}:${target.running ? 1 : 0}:${target.cameraMode}:${quantizedProgress}`;
    if (!force && sig === lastSentSigRef.current) return;
    lastSentSigRef.current = sig;
    const payload = safeJsonForScript({ ...target, progress: quantizedProgress });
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
        onLoadEnd={() => pushState(latestStateRef.current, true)}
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
