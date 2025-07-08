import { Command } from 'commander';
import { exit } from '../exit';


export const addExitCommand = (program: Command) => {
  program
    .command('exit')
    .action(() => {
      exit();
    })
  ;
}
