import * as commander from 'commander';
import { writeLine } from '../io';
import { XmtpService } from '../../utils/xmtp';

export const addMyIdentifierCommand = (program: commander.Command) => {
  program
    .command('me:identifier')
    .action(() => {
      const client = XmtpService.getPersistentClient();
      if (!client) {
        return;
      }

      writeLine(`My identifier: ${client.accountIdentifier?.identifier}`);
    })
  ;
}