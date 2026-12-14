import { NativeModules, NativeEventEmitter, Platform } from 'react-native';
import { useState, useEffect, useCallback, useRef } from 'react';

const { CinePipModule } = NativeModules;

const pipEmitter = CinePipModule ? new NativeEventEmitter(CinePipModule) : null;

/**
 * Check if the device hardware & OS supports Picture-in-Picture
 */
export const isPipSupported = async () => {
  if (Platform.OS !== 'android' || !CinePipModule) {
    return false;
  }
  try {
    return await CinePipModule.isPictureInPictureSupported();
  } catch (error) {
    console.warn('[PipService] isPipSupported check error:', error);
    return false;
  }
};

/**
 * Check if the app is currently in Picture-in-Picture mode
 */
export const isPipMode = async () => {
  if (Platform.OS !== 'android' || !CinePipModule) {
    return false;
  }
  try {
    return await CinePipModule.isPictureInPictureMode();
  } catch (error) {
    console.warn('[PipService] isPipMode check error:', error);
    return false;
  }
};

/**
 * Enter Native System Picture-in-Picture mode with specified aspect ratio (default 16:9)
 */
export const enterPictureInPicture = async (aspectRatioWidth = 16, aspectRatioHeight = 9) => {
  if (Platform.OS !== 'android' || !CinePipModule) {
    return false;
  }
  try {
    return await CinePipModule.enterPictureInPicture(aspectRatioWidth, aspectRatioHeight);
  } catch (error) {
    console.warn('[PipService] enterPictureInPicture error:', error);
    return false;
  }
};

/**
 * Enable or disable auto-entering PiP when pressing Home / switching apps
 */
export const setAutoEnterPip = async (enabled, aspectRatioWidth = 16, aspectRatioHeight = 9) => {
  if (Platform.OS !== 'android' || !CinePipModule) {
    return false;
  }
  try {
    return await CinePipModule.setAutoEnterEnabled(enabled, aspectRatioWidth, aspectRatioHeight);
  } catch (error) {
    console.warn('[PipService] setAutoEnterPip error:', error);
    return false;
  }
};

/**
 * Subscribe to PiP mode status changes (enter / exit PiP)
 */
export const subscribePipStatus = (callback) => {
  if (!pipEmitter) return () => {};

  const subscription = pipEmitter.addListener(
    'onPictureInPictureStatusChanged',
    (event) => {
      if (typeof callback === 'function') {
        callback(Boolean(event?.isInPictureInPictureMode));
      }
    }
  );

  return () => {
    subscription.remove();
  };
};

/**
 * React hook to manage native Picture-in-Picture state inside components
 */
export const usePictureInPicture = ({ autoEnter = false, aspectRatio = [16, 9] } = {}) => {
  const [supported, setSupported] = useState(false);
  const [isInPip, setIsInPip] = useState(false);
  const [w, h] = aspectRatio;
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    isPipSupported().then((isSup) => {
      if (isMountedRef.current) {
        setSupported(isSup);
      }
    });

    const unsubscribe = subscribePipStatus((inPip) => {
      if (isMountedRef.current) {
        setIsInPip(inPip);
      }
    });

    return () => {
      isMountedRef.current = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (supported && autoEnter) {
      setAutoEnterPip(true, w, h);
    }
    return () => {
      if (supported && autoEnter) {
        setAutoEnterPip(false, w, h);
      }
    };
  }, [supported, autoEnter, w, h]);

  const enterPip = useCallback(async () => {
    return await enterPictureInPicture(w, h);
  }, [w, h]);

  return {
    isSupported: supported,
    isInPipMode: isInPip,
    enterPip,
  };
};

export default {
  isPipSupported,
  isPipMode,
  enterPictureInPicture,
  setAutoEnterPip,
  subscribePipStatus,
  usePictureInPicture,
};

