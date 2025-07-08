import readline from 'node:readline/promises';
import parseArgsStringToArgv from 'string-argv';

export const getIo = (): readline.Interface => {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: true,
  });
};

export const writeLine = (data: string): void => {
  const io = getIo();

  io.write(`${data}\n`);

  io.close();
};

export const readArgs = async (question: string|null): Promise<Array<string>> => {
  const io = getIo();

  const input = await io.question(question || '');
  io.close();

  return parseArgsStringToArgv(input);
};
