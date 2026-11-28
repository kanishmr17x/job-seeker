import { useContext } from 'react';
import {
  ToastContext,
  type ToastContextValue,
} from '../context/toastContextValue';

const FALLBACK_TOAST_CONTEXT: ToastContextValue = {
  toasts: [],
  showToast: () => {},
  dismissToast: () => {},
};

export function useToast(): ToastContextValue {
  return useContext(ToastContext) ?? FALLBACK_TOAST_CONTEXT;
}
