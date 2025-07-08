import * as commander from 'commander';
import {
  getPersistentClient,
  publicAddressesToInboxesIds
} from '../../utils/xmtp';
import { Dm, ExtractCodecContentTypes, Group } from '@xmtp/node-sdk';
import { writeLine } from '../io';

export const addDeleteGroupMembersCommand = (program: commander.Command) => {
  program
    .command('groups:deleteMembers')
    .argument('groupId')
    .argument('membersPublicAddresses...')
    .action(async (groupId, membersPublicAddresses) => {
      const client = getPersistentClient();
      if (!client) {
        return;
      }

      const group: Group<ExtractCodecContentTypes>|Dm<ExtractCodecContentTypes>|undefined = await client.conversations.getConversationById(groupId);

      if (!(group instanceof Group)) {
        console.log('Group not found');

        return;
      }

      let inboxes: Array<string> = [];
      try {
        inboxes = await publicAddressesToInboxesIds(client, membersPublicAddresses);
      } catch (e: any) {
        writeLine(e.toString());

        return;
      }

      await group.removeMembers(inboxes);
    })
  ;
}