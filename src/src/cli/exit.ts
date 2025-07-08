
let exitValue = false;

export const isExit = (): boolean => exitValue;

export const exit = () => exitValue = true;
