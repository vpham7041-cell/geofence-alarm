export type MorningLightAlarm = {
  id: string;
  label: string;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  repeatDays: number[]; // 0=Sun..6=Sat, empty = every day
  soundUri?: string;
};

export type LightMonitorConfig = {
  thresholdLux: number;
  wakeToSample: boolean; // periodically light the screen to sample while screen off
  alarms: MorningLightAlarm[];
};
