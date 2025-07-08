import * as commander from 'commander';
import { getPersistentClient } from '../../utils/xmtp';
import { Dm, ExtractCodecContentTypes, Group } from '@xmtp/node-sdk';
import { writeLine } from '../io';

export const addSendMessageCommand = (program: commander.Command) => {
  program
    .command('groups:sendMessage')
    .argument('groupId')
    .argument('message')
    .action(async (groupId, message) => {
      const client = getPersistentClient();
      if (!client) {
        return;
      }

      const group: Group<ExtractCodecContentTypes>|Dm<ExtractCodecContentTypes>|undefined =
        await client.conversations.getConversationById(groupId);

      if (!(group instanceof Group)) {
        writeLine('Group not found');

        return;
      }

      await group.send(message);
    })
  ;
}