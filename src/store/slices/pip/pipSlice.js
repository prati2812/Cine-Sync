import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  activeStream: null,
  isInAppPip: false,
  isMuted: false,
  isSystemPip: false,
};

const pipSlice = createSlice({
  name: 'pip',
  initialState,
  reducers: {
    openInAppPip: (state, action) => {
      state.activeStream = {
        ...action.payload,
        currentTime: action.payload.currentTime || 0,
        duration: action.payload.duration || 0,
        playing: action.payload.playing !== undefined ? action.payload.playing : true,
      };
      state.isInAppPip = true;
    },
    closeInAppPip: (state) => {
      state.activeStream = null;
      state.isInAppPip = false;
    },
    updatePipProgress: (state, action) => {
      if (state.activeStream) {
        if (typeof action.payload.currentTime === 'number') {
          state.activeStream.currentTime = action.payload.currentTime;
        }
        if (typeof action.payload.duration === 'number' && action.payload.duration > 0) {
          state.activeStream.duration = action.payload.duration;
        }
      }
    },
    setPipPlaying: (state, action) => {
      if (state.activeStream) {
        state.activeStream.playing = action.payload;
      }
    },
    setPipMuted: (state, action) => {
      state.isMuted = action.payload;
    },
    setSystemPipActive: (state, action) => {
      state.isSystemPip = action.payload;
    },
  },
});

export const {
  openInAppPip,
  closeInAppPip,
  updatePipProgress,
  setPipPlaying,
  setPipMuted,
  setSystemPipActive,
} = pipSlice.actions;

export default pipSlice.reducer;

