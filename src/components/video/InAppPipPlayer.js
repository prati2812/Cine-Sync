import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  PanResponder,
  Dimensions,
  Platform,
  StatusBar,
} from 'react-native';
import { useSelector, useDispatch } from 'react-redux';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import LinearGradient from 'react-native-linear-gradient';
import CineVideoPlayer from './CineVideoPlayer';
import {
  closeInAppPip,
  updatePipProgress,
  setPipPlaying,
} from '../../store/slices/pip/pipSlice';
import { navigate, getCurrentRoute, navigationRef } from '../../navigation/navigationRef';
import colors from '../../theme/Colors';
import { saveLocalProgress } from '../../services/video/CineSyncEngine';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const CARD_WIDTH = Math.min(Math.round(SCREEN_WIDTH * 0.62), 250);
const VIDEO_HEIGHT = Math.round((CARD_WIDTH * 9) / 16);
const TOTAL_HEIGHT = VIDEO_HEIGHT + 36;

const InAppPipPlayer = () => {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();

  const { activeStream, isInAppPip } = useSelector((state) => state.pip || {});
  const [showControls, setShowControls] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [activeRouteName, setActiveRouteName] = useState(() => getCurrentRoute()?.name || null);
  const controlsTimeoutRef = useRef(null);
  const videoPlayerRef = useRef(null);

  useEffect(() => {
    const handleRouteUpdate = () => {
      const route = getCurrentRoute()?.name || null;
      setActiveRouteName(route);
    };

    handleRouteUpdate();

    if (navigationRef.isReady()) {
      const unsubscribe = navigationRef.addListener('state', handleRouteUpdate);
      return unsubscribe;
    }
  }, []);

  const initialX = SCREEN_WIDTH - CARD_WIDTH - 16;
  const initialY = SCREEN_HEIGHT - TOTAL_HEIGHT - Math.max(insets.bottom, 16) - 75;

  const pan = useRef(new Animated.ValueXY({ x: initialX, y: initialY })).current;
  const lastOffsetRef = useRef({ x: initialX, y: initialY });

  useEffect(() => {
    pan.setValue({ x: initialX, y: initialY });
    lastOffsetRef.current = { x: initialX, y: initialY };
  }, [initialX, initialY, pan]);

  useEffect(() => {
    if (activeStream?.playing !== undefined) {
      setIsPlaying(activeStream.playing);
    }
  }, [activeStream?.playing]);

  const minX = 8;
  const maxX = SCREEN_WIDTH - CARD_WIDTH - 8;
  const minY = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight || 28) : 12
  ) + 8;
  const maxY = SCREEN_HEIGHT - TOTAL_HEIGHT - Math.max(insets.bottom, 16) - 20;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gestureState) => {
          return Math.abs(gestureState.dx) > 4 || Math.abs(gestureState.dy) > 4;
        },
        onPanResponderGrant: () => {
          pan.extractOffset();
        },
        onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
          useNativeDriver: false,
        }),
        onPanResponderRelease: (_, gestureState) => {
          pan.flattenOffset();
          const targetX = Math.max(minX, Math.min(maxX, lastOffsetRef.current.x + gestureState.dx));
          const targetY = Math.max(minY, Math.min(maxY, lastOffsetRef.current.y + gestureState.dy));

          const snapX = targetX > SCREEN_WIDTH / 2 - CARD_WIDTH / 2 ? maxX : minX;

          Animated.spring(pan, {
            toValue: { x: snapX, y: targetY },
            friction: 7,
            tension: 50,
            useNativeDriver: false,
          }).start();

          lastOffsetRef.current = { x: snapX, y: targetY };
        },
      }),
    [pan, minX, maxX, minY, maxY]
  );

  const resetControlsTimeout = useCallback(() => {
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }
    controlsTimeoutRef.current = setTimeout(() => {
      setShowControls(false);
    }, 3200);
  }, []);

  const handleCardTap = useCallback(() => {
    setShowControls((prev) => {
      const next = !prev;
      if (next) {
        resetControlsTimeout();
      }
      return next;
    });
  }, [resetControlsTimeout]);

  const togglePlayPause = useCallback(() => {
    const nextPlaying = !isPlaying;
    setIsPlaying(nextPlaying);
    dispatch(setPipPlaying(nextPlaying));
    if (nextPlaying) {
      videoPlayerRef.current?.play();
    } else {
      videoPlayerRef.current?.pause();
    }
    resetControlsTimeout();
  }, [isPlaying, dispatch, resetControlsTimeout]);

  const handleMaximize = useCallback(() => {
    if (!activeStream) return;
    const streamToRestore = { ...activeStream, playing: isPlaying };
    dispatch(closeInAppPip());

    const isSolo = Boolean(
      streamToRestore.isSolo ??
      streamToRestore.isLocalSolo ??
      (!streamToRestore.roomId || (typeof streamToRestore.roomId === 'string' && streamToRestore.roomId.startsWith('solo_')))
    );

    navigate('Streaming', {
      streamUrl: streamToRestore.streamUrl,
      roomName: streamToRestore.roomName,
      roomId: streamToRestore.roomId,
      isLocalSolo: isSolo,
      isSolo,
      isCreator: streamToRestore.isCreator ?? isSolo,
      initialPosition: streamToRestore.currentTime || 0,
      playing: isPlaying,
      thumbnail: streamToRestore.thumbnail,
    });
  }, [activeStream, isPlaying, dispatch]);

  const handleClose = useCallback(() => {
    if (activeStream) {
      const cur = activeStream.currentTime || 0;
      const dur = activeStream.duration || 0;
      if (cur > 0) {
        saveLocalProgress(activeStream.streamUrl || activeStream.roomId, cur, dur, activeStream.roomId);
      }
    }
    dispatch(closeInAppPip());
  }, [activeStream, dispatch]);

  const handleProgress = useCallback(
    (data) => {
      if (data && typeof data.currentTime === 'number') {
        dispatch(
          updatePipProgress({
            currentTime: data.currentTime,
            duration: data.duration,
          })
        );
      }
    },
    [dispatch]
  );

  if (!isInAppPip || !activeStream || !activeStream.streamUrl || activeRouteName === 'Streaming') {
    return null;
  }

  const roomTitle = activeStream.roomName || 'Live Screening';
  const progressPercent = activeStream.duration > 0
    ? Math.min(100, Math.max(0, ((activeStream.currentTime || 0) / activeStream.duration) * 100))
    : 0;

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: pan.getTranslateTransform(),
        },
      ]}
      {...panResponder.panHandlers}
    >
      <TouchableOpacity
        activeOpacity={1}
        onPress={handleCardTap}
        style={styles.cardInner}
      >
        {/* Ambient Top Glow Linear Gradient */}
        <LinearGradient
          colors={['rgba(124, 58, 237, 0.28)', 'rgba(6, 182, 212, 0.12)', 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFillObject}
          pointerEvents="none"
        />

        {/* Video Player Display Container */}
        <View style={styles.videoWrap}>
          <CineVideoPlayer
            ref={videoPlayerRef}
            url={activeStream.streamUrl}
            playing={isPlaying}
            initialPosition={activeStream.currentTime || 0}
            onProgress={handleProgress}
            onStateChange={({ isPlaying: playerPlaying }) => {
              if (typeof playerPlaying === 'boolean' && playerPlaying !== isPlaying) {
                setIsPlaying(playerPlaying);
                dispatch(setPipPlaying(playerPlaying));
              }
            }}
            resizeMode="cover"
            style={StyleSheet.absoluteFill}
          />

          {/* Floating Controls Overlay */}
          {showControls && (
            <View style={styles.controlsOverlay}>
              <TouchableOpacity
                style={styles.centerPlayBtn}
                onPress={togglePlayPause}
                activeOpacity={0.8}
              >
                <MaterialIcons
                  name={isPlaying ? 'pause' : 'play-arrow'}
                  size={24}
                  color="#FFF"
                />
              </TouchableOpacity>
            </View>
          )}

          {/* Thin Scrub Indicator Bar */}
          <View style={styles.progressBarTrack}>
            <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
          </View>
        </View>

        {/* Bottom Bar: Title, Maximize, and Close */}
        <View style={styles.bottomBar}>
          <View style={styles.titleRow}>
            <View style={styles.liveDot} />
            <Text style={styles.roomTitleText} numberOfLines={1}>
              {roomTitle}
            </Text>
          </View>

          <View style={styles.actionButtonsRow}>
            <TouchableOpacity
              style={styles.actionIconBtn}
              onPress={handleMaximize}
              activeOpacity={0.8}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            >
              <MaterialIcons name="open-in-full" size={15} color={colors.CYAN_ACCENT} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionIconBtn}
              onPress={handleClose}
              activeOpacity={0.8}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            >
              <MaterialIcons name="close" size={16} color={colors.SUB_TITLE_COLOR} />
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: CARD_WIDTH,
    height: TOTAL_HEIGHT,
    zIndex: 99999,
    elevation: 99999,
  },
  cardInner: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.SURFACE_ELEVATED,
    borderRadius: 14,
    borderWidth: 1.2,
    borderColor: 'rgba(6, 182, 212, 0.35)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.65,
    shadowRadius: 14,
    elevation: 16,
  },
  videoWrap: {
    width: '100%',
    height: VIDEO_HEIGHT,
    backgroundColor: '#000',
    position: 'relative',
    overflow: 'hidden',
  },
  controlsOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 4, 10, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
  },
  centerPlayBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(15, 15, 26, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  progressBarTrack: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 2.5,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    zIndex: 3,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: colors.CYAN_ACCENT,
  },
  bottomBar: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    backgroundColor: colors.SURFACE_COLOR,
    borderTopWidth: 1,
    borderTopColor: colors.BORDER_SUBTLE,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 6,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 2,
    backgroundColor: colors.LIVE_RED,
    marginRight: 6,
  },
  roomTitleText: {
    color: colors.TITLE_COLOR,
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
  },
  actionButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionIconBtn: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default React.memo(InAppPipPlayer);

