import * as commander from 'commander';
import { writeLine } from '../io';
import { XmtpService } from '../../utils/xmtp';

export const addCreateGroupCommand = (program: commander.Command) => {
  program
    .command('groups:create')
    .argument('publicAddresses...')
    .action(async (publicAddresses) => {
      const client = XmtpService.getPersistentClient();
      if (!client) {
        return;
      }

      let inboxes: Array<string> = [];

      try {
        inboxes = await XmtpService.publicAddressesToInboxesIds(client, publicAddresses);
      } catch (e: any) {
        writeLine(e.toString());

        return;
      }

      const group = await client.conversations.newGroup(inboxes);
      const addAdminsPromises = inboxes.map((inbox) => group.addAdmin(inbox));
      await Promise.all(addAdminsPromises);
      writeLine(`New group id: ${group.id}`);
    })
  ;
}