// Re-export the native module. On web, it will be resolved to AlarmPlayerModule.web.ts
// and on native platforms to AlarmPlayerModule.ts
export { default } from './src/AlarmPlayerModule';
export * from './src/AlarmPlayer.types';
