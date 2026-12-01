/**
 * Timer Context - Core state management for the timer application
 * @module TimerContext
 */
/* eslint-disable react-hooks/exhaustive-deps */

import type { Timer } from '@workout-timer/core';
import { createTimer, CountdownWrapper } from '@workout-timer/core';
import { createContext, useContext, useState, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

import type { TimerConfig } from '../hooks/useTimerConfig';
import { attachLifecycleTracker } from '../lifecycle/lifecycleTracker';
import type { TimerLifecycleEvent } from '../lifecycle/lifecycleTracker';
import type { ExtendedTimerSnapshot } from '../types/timer.types';
import { TimerError, TimerErrorType } from '../types/timer.types';


/**
 * Timer context value interface
 * @interface TimerContextValue
 */
export interface TimerContextValue {
  /** Timer instance */
  timer: Timer | null;
  /** Current timer snapshot */
  snapshot: ExtendedTimerSnapshot | null;
  /** Current timer type */
  timerType: string;
  /** Round counter for AMRAP */
  roundCount: number;
  /** Loading state */
  isLoading: boolean;
  /** Error state */
  error: TimerError | null;
  /** Handle round completion */
  handleRoundComplete: () => void;
  /** Reset round counter */
  resetRoundCount: () => void;
  /** Clear error state */
  clearError: () => void;
  /** Timer configuration */
  config: TimerConfig;
}

const TimerContext = createContext<TimerContextValue | null>(null);

export function useTimerContext() {
  const context = useContext(TimerContext);
  if (!context) {
    throw new Error('useTimerContext must be used within TimerProvider');
  }
  return context;
}

interface TimerProviderProps {
  children: ReactNode;
  config: TimerConfig;
  soundEnabled?: boolean;
  countdownEnabled?: boolean;
  countdownTime?: number;
  /**
   * Optional vendor-neutral lifecycle hook (start / pause / complete / abandon).
   * Use it to feed your own analytics. Errors thrown here are swallowed.
   */
  onTimerEvent?: (event: TimerLifecycleEvent) => void;
}

export function TimerProvider({
  children,
  config,
  soundEnabled = true,
  countdownEnabled = true,
  countdownTime = 10,
  onTimerEvent
}: TimerProviderProps) {
  // Kept in a ref so a new callback identity never rebuilds the timer.
  const onTimerEventRef = useRef(onTimerEvent);
  onTimerEventRef.current = onTimerEvent;

  const [timer, setTimer] = useState<Timer | null>(null);
  const [snapshot, setSnapshot] = useState<ExtendedTimerSnapshot | null>(null);
  const [roundCount, setRoundCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<TimerError | null>(null);

  useEffect(() => {
    setIsLoading(true);
    setError(null);
    
    try {
      // Clean up previous timer
      if (timer) {
        timer.reset();
      }

      // Create new timer based on config
      let newTimer = createTimer(config) as Timer;

      // Wrap with countdown if enabled
      const hasCountdown = countdownEnabled && countdownTime > 0;
      if (hasCountdown) {
        newTimer = new CountdownWrapper(newTimer, countdownTime) as Timer;
      }

      attachLifecycleTracker(newTimer, {
        timerType: config.type,
        config,
        countdownEnabled: hasCountdown,
        emit: (event) => onTimerEventRef.current?.(event),
      });

      // Set up event listeners
      newTimer.on('tick', (...args: unknown[]) => {
        const snap = args[0] as ExtendedTimerSnapshot;
        setSnapshot(snap);
      });
      
      newTimer.on('stateChange', () => {
        setSnapshot(newTimer.getSnapshot());
      });

    newTimer.on('finish', () => {
      // Timer finished
    });

    newTimer.on('roundStart', (..._args: unknown[]) => {
      // Round started
    });
    
    newTimer.on('workStart', () => {
    });
    
    newTimer.on('restStart', () => {
    });

    // Configure sound
    if (newTimer.setSoundEnabled) {
      newTimer.setSoundEnabled(soundEnabled);
    }

      setTimer(newTimer);
      setSnapshot(newTimer.getSnapshot());
      setRoundCount(0);
      setIsLoading(false);

      // Cleanup
      return () => {
        if (newTimer) {
          newTimer.reset();
        }
      };
    } catch (err) {
      const timerError = new TimerError(
        'Failed to initialize timer',
        TimerErrorType.INITIALIZATION_ERROR,
        err as Error
      );
      setError(timerError);
      setIsLoading(false);
      console.error('Timer initialization error:', err);
    }
    return undefined;
  }, [config, countdownEnabled, countdownTime]);

  useEffect(() => {
    if (timer && timer.setSoundEnabled) {
      timer.setSoundEnabled(soundEnabled);
    }
  }, [soundEnabled, timer]);

  const handleRoundComplete = () => {
    if (!timer) return;
    
    if (config.type === 'amrap' && 'incrementRound' in timer && typeof timer.incrementRound === 'function') {
      timer.incrementRound();
      setRoundCount(prev => prev + 1);
    } else if (config.type === 'forTime' && 'completeRound' in timer && typeof timer.completeRound === 'function') {
      timer.completeRound();
    }
  };

  const resetRoundCount = () => {
    setRoundCount(0);
  };

  const clearError = () => {
    setError(null);
  };

  const value: TimerContextValue = {
    timer,
    snapshot,
    timerType: config.type,
    roundCount,
    isLoading,
    error,
    handleRoundComplete,
    resetRoundCount,
    clearError,
    config,
  };

  return (
    <TimerContext.Provider value={value}>
      {children}
    </TimerContext.Provider>
  );
}
