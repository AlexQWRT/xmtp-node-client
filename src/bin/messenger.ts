import 'dotenv/config';
import * as commander from 'commander';
import { addStartCommand } from '../src/cli/commands/start';

const program = new commander.Command();
program.exitOverride();

addStartCommand(program);

await program
  .parseAsync(process.argv)
  .catch(() => {
    // do nothing
  })
;

process.exit(0);