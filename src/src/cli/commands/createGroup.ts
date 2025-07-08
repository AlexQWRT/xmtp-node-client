import * as commander from 'commander';
import {
  getPersistentClient,
  publicAddressesToInboxesIds
} from '../../utils/xmtp';
import { writeLine } from '../io';

export const addCreateGroupCommand = (program: commander.Command) => {
  program
    .command('groups:create')
    .argument('publicAddresses...')
    .action(async (publicAddresses) => {
      const client = getPersistentClient();
      if (!client) {
        return;
      }

      let inboxes: Array<string> = [];

      try {
        inboxes = await publicAddressesToInboxesIds(client, publicAddresses);
      } catch (e: any) {
        writeLine(e.toString());

        return;
      }

      const group = await client.conversations.newGroup(inboxes);
      writeLine(`New group id: ${group.id}`);
    })
  ;
}