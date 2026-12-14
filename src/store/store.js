import { configureStore } from '@reduxjs/toolkit';
import userReducer from './slices/user/userSlice';
import pipReducer from './slices/pip/pipSlice';

export const store = configureStore({
  reducer: {
    user: userReducer,
    pip: pipReducer,
  },
});
