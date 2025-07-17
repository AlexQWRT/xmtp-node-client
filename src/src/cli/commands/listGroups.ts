import * as commander from 'commander';
import { writeLine } from '../io';
import { ExtractCodecContentTypes, Group, GroupMember } from '@xmtp/node-sdk';
import { XmtpService } from '../../utils/xmtp';

export const addListGroupsCommand = (program: commander.Command) => {
  program
    .command('groups:list')
    .action(async () => {
      const client = XmtpService.getPersistentClient();
      if (!client) {
        return;
      }

      const groups = client.conversations.listGroups();
      const groupsWithMembers: Map<string, {
        group: Group<ExtractCodecContentTypes>,
        members: Array<GroupMember>,
      }> = new Map();
      const membersPromises: Array<Promise<{
        groupId: string,
        members: Array<GroupMember>,
      }>> = [];

      groups.forEach((group) => {
        const membersPromise = new Promise<{
          groupId: string,
          members: Array<GroupMember>,
        }>(async (resolve) => {
          const members = await group.members();

          resolve({
            groupId: group.id,
            members,
          });
        });
        membersPromises.push(membersPromise);
        
        groupsWithMembers.set(group.id, {
          group: group,
          members: [],
        });
      });

      (await Promise.all(membersPromises)).map((groupMembers) => {
        groupsWithMembers.get(groupMembers.groupId)?.members.push(...groupMembers.members);
      });

      let counter = 1;
      groupsWithMembers.forEach(({group, members}, groupId) => {
        writeLine(`${counter}. {name: '${group.name}', id: '${groupId}'}`);
        members.map((member: GroupMember) => {
          writeLine(`  - {memberInboxId: '${member.inboxId}, permissionLevel: ${member.permissionLevel}'}`);
        });

        counter++;
      });

    })
  ;
}