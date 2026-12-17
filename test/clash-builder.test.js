import { describe, it, expect } from 'vitest';
import yaml from 'js-yaml';
import { createTranslator } from '../src/i18n/index.js';
import { ClashConfigBuilder } from '../src/builders/ClashConfigBuilder.js';
import { sanitizeClashProxyGroups } from '../src/builders/helpers/clashConfigUtils.js';

// Create translator for tests
const t = createTranslator('zh-CN');

describe('Clash Builder Tests', () => {
  it('defaults GLOBAL to REJECT and lists strategy groups in YAML order', async () => {
    const input = 'ss://YWVzLTEyOC1nY206dGVzdA@example.com:443#Max-Test';
    const builder = new ClashConfigBuilder(input, 'minimal', [], null, 'zh-CN', 'mihomo');
    const built = yaml.load(await builder.build());
    const groupNames = built['proxy-groups'].filter(group => group.name !== 'GLOBAL').map(group => group.name);

    expect(built.mode).toBe('rule');
    expect(groupNames[0]).toBe('🚀 节点选择');
    expect(built['proxy-groups'].find(group => group.name === 'GLOBAL')).toEqual({
      name: 'GLOBAL',
      type: 'select',
      'default-selected': 'REJECT',
      'exclude-type': 'Direct|Compatible',
      proxies: ['REJECT', ...groupNames, 'Max-Test']
    });
  });

  it('excludes groups that depend on GLOBAL from its member list', async () => {
    const base = {
      proxies: [],
      'proxy-groups': [
        { name: 'Parent', type: 'select', proxies: ['Child'] },
        { name: 'Child', type: 'select', proxies: ['GLOBAL'] },
        { name: 'Independent', type: 'select', proxies: ['DIRECT'] }
      ]
    };
    const builder = new ClashConfigBuilder('', 'minimal', [], base, 'zh-CN', 'mihomo');
    const built = yaml.load(await builder.build());
    const globalGroup = built['proxy-groups'].find(group => group.name === 'GLOBAL');

    expect(globalGroup.proxies).toContain('Independent');
    expect(globalGroup.proxies).not.toContain('Parent');
    expect(globalGroup.proxies).not.toContain('Child');
    expect(built['proxy-groups'].find(group => group.name === 'Child').proxies).toEqual(['GLOBAL']);
  });

  it('keeps an explicitly imported GLOBAL group', async () => {
    const input = `
proxies:
  - name: custom-node
    type: ss
    server: example.com
    port: 443
    cipher: aes-128-gcm
    password: test
proxy-groups:
  - name: GLOBAL
    type: select
    proxies: [REJECT, DIRECT]
`;
    const builder = new ClashConfigBuilder(input, 'minimal', [], null, 'zh-CN', 'mihomo');
    const built = yaml.load(await builder.build());

    expect(built['proxy-groups'].filter(group => group.name === 'GLOBAL')).toEqual([
      { name: 'GLOBAL', type: 'select', proxies: ['REJECT', 'DIRECT'] }
    ]);
  });

  it('generates only a mixed proxy port and enables TCP concurrency by default', async () => {
    const builder = new ClashConfigBuilder('', 'minimal', [], null, 'zh-CN', 'mihomo');
    const built = yaml.load(await builder.build());

    expect(built).toMatchObject({ 'mixed-port': 2333, 'allow-lan': false, 'tcp-concurrent': true });
    expect(built).not.toHaveProperty('port');
    expect(built).not.toHaveProperty('socks-port');
  });

  it.each([
    ['port: 2333\nsocks-port: 2334', undefined],
    ['port: 2333\nsocks-port: 2334\nmixed-port: 7890', 7890]
  ])('preserves explicit proxy ports in imported YAML', async (ports, mixedPort) => {
    const input = `${ports}
tcp-concurrent: false
proxies:
  - name: local
    type: ss
    server: example.com
    port: 443
    cipher: aes-128-gcm
    password: test`;
    const builder = new ClashConfigBuilder(input, 'minimal', [], null, 'zh-CN', 'mihomo');
    const built = yaml.load(await builder.build());

    expect(built).toMatchObject({ port: 2333, 'socks-port': 2334, 'tcp-concurrent': false });
    expect(built['mixed-port']).toBe(mixedPort);
  });

  it('should clean up proxy-groups and remove non-existent proxies', async () => {
    const input = `
proxies:
  - name: Valid-SS
    type: ss
    server: example.com
    port: 443
    cipher: aes-128-gcm
    password: test
proxy-groups:
  - name: 自定义选择
    type: select
    proxies:
      - DIRECT
      - REJECT
      - Valid-SS
      - NotExist
    `;

    const builder = new ClashConfigBuilder(input, 'minimal', [], null, 'zh-CN', 'test-agent');
    const yamlText = await builder.build();
    const built = yaml.load(yamlText);

    const grp = (built['proxy-groups'] || []).find(g => g && g.name === '自定义选择');
    expect(grp).toBeDefined();

    const expected = ['DIRECT', 'REJECT', 'Valid-SS'];
    const actual = grp.proxies || [];

    expect(actual).toEqual(expected);
  });

  it('should reference user-defined proxy-providers in generated proxy-groups', async () => {
    const input = `
proxy-providers:
  my-provider:
    type: http
    url: https://example.com/sub
    path: ./my.yaml
    interval: 3600

proxies:
  - name: local
    type: ss
    server: 127.0.0.1
    port: 1080
    cipher: aes-256-gcm
    password: test
`;

    const builder = new ClashConfigBuilder(input, 'minimal', [], null, 'zh-CN', 'test-agent');
    const yamlText = await builder.build();
    const built = yaml.load(yamlText);

    const nodeSelect = (built['proxy-groups'] || []).find(g => g && g.name === '🚀 节点选择');
    expect(nodeSelect).toBeDefined();
    expect(nodeSelect.use).toContain('my-provider');
  });

  it('sanitizeClashProxyGroups should not remove provider node references when group uses providers', () => {
    const config = {
      proxies: [],
      'proxy-groups': [
        {
          name: 'Custom Group',
          type: 'select',
          use: ['my-provider'],
          proxies: ['node-from-provider']
        }
      ]
    };

    sanitizeClashProxyGroups(config);

    const grp = (config['proxy-groups'] || [])[0];
    expect(grp).toBeDefined();
    expect(grp.proxies).toContain('node-from-provider');
  });

  it('should default Private and Location:CN groups to DIRECT', async () => {
    const input = `
ss://YWVzLTEyOC1nY206dGVzdA@example.com:443#HK-Node-1
ss://YWVzLTEyOC1nY206dGVzdA@example.com:444#US-Node-1
    `;

    const builder = new ClashConfigBuilder(input, 'minimal', [], null, 'zh-CN', 'test-agent');
    const yamlText = await builder.build();
    const built = yaml.load(yamlText);

    const privateName = t('outboundNames.Private');
    const cnName = t('outboundNames.Location:CN');

    const privateGroup = (built['proxy-groups'] || []).find(g => g && g.name === privateName);
    const cnGroup = (built['proxy-groups'] || []).find(g => g && g.name === cnName);

    expect(privateGroup).toBeDefined();
    expect(cnGroup).toBeDefined();

    // DIRECT should be the first option (default selected)
    expect(privateGroup.proxies[0]).toBe('DIRECT');
    expect(cnGroup.proxies[0]).toBe('DIRECT');

    // The China IP rule keeps domestic sites direct, so unmatched traffic defaults to the proxy.
    const fallbackName = t('outboundNames.Fall Back');
    const fallbackGroup = (built['proxy-groups'] || []).find(g => g && g.name === fallbackName);
    expect(fallbackGroup).toBeDefined();
    expect(fallbackGroup.proxies[0]).toBe(t('outboundNames.Node Select'));
  });

  it('should include direct node names in normal select groups when groupByCountry is enabled', async () => {
    const input = `
ss://YWVzLTEyOC1nY206dGVzdA@example.com:443#HK-Node-1
ss://YWVzLTEyOC1nY206dGVzdA@example.com:444#US-Node-1
    `;

    const builder = new ClashConfigBuilder(input, ['Google'], [], null, 'zh-CN', 'test-agent', true);
    const yamlText = await builder.build();
    const built = yaml.load(yamlText);

    const googleGroup = (built['proxy-groups'] || []).find(g => g && g.name === t('outboundNames.Google'));
    expect(googleGroup).toBeDefined();
    expect(googleGroup.proxies).toContain('HK-Node-1');
    expect(googleGroup.proxies).toContain('US-Node-1');
  });

  it('should build tiered Pro, Max and SE groups from prefixed node names', async () => {
    const input = `
ss://YWVzLTEyOC1nY206dGVzdA@example.com:443#Pro-DC9-VLESS
ss://YWVzLTEyOC1nY206dGVzdA@example.com:444#Max-Oracle-CF
ss://YWVzLTEyOC1nY206dGVzdA@example.com:445#SE-Oracle-VLESS
    `;

    const builder = new ClashConfigBuilder(input, 'balanced', [], null, 'zh-CN', 'test-agent');
    const built = yaml.load(await builder.build());
    const groups = new Map((built['proxy-groups'] || []).map(group => [group.name, group]));

    expect(groups.get('💎 Pro')?.type).toBe('select');
    expect(groups.get('💎 Pro')?.proxies).toEqual(['Pro-DC9-VLESS']);
    expect(groups.get('🚀 Max Auto')?.type).toBe('url-test');
    expect(groups.get('🚀 Max Auto')?.proxies).toEqual(['Max-Oracle-CF']);
    expect(groups.get('📦 Max')?.proxies?.[0]).toBe('🚀 Max Auto');
    expect(groups.get('☁️ SE')?.proxies).toEqual(['SE-Oracle-VLESS']);

    const ai = groups.get('💬 AI 服务');
    expect(ai?.proxies?.[0]).toBe('🚀 节点选择');
    expect(groups.get('Ⓜ️ 微软服务')?.proxies?.[0]).toBe('DIRECT');
    expect(groups.get('🍏 苹果服务')?.proxies?.[0]).toBe('DIRECT');
    expect(groups.get('📹 油管视频')?.proxies?.[0]).toBe('🚀 节点选择');
    expect(groups.get('🔍 谷歌服务')?.proxies?.[0]).toBe('🚀 节点选择');
    expect(groups.get('📲 电报消息')?.proxies?.[0]).toBe('📦 Max');
    expect(groups.get('🐱 Github')?.proxies?.[0]).toBe('📦 Max');
    expect(groups.get('🌐 社交媒体')?.proxies?.[0]).toBe('🚀 节点选择');
    expect(groups.get('🎬 流媒体')?.proxies?.[0]).toBe('🚀 节点选择');
    expect(groups.get('🌐 非中国')?.proxies?.[0]).toBe('📦 Max');
    expect(groups.get('🐟 漏网之鱼')?.proxies?.[0]).toBe('📦 Max');
    expect(groups.get('🌐 非中国')?.proxies).toContain('🚀 节点选择');
    expect(groups.get('🐟 漏网之鱼')?.proxies).toContain('🚀 节点选择');

    for (const groupName of [
      '💬 AI 服务', '📹 油管视频', '🔍 谷歌服务', '📲 电报消息',
      '🐱 Github', '🌐 社交媒体', '🎬 流媒体', '🌐 非中国', '🐟 漏网之鱼'
    ]) {
      expect(groups.get(groupName)?.proxies).not.toContain('⚡ 自动选择');
    }
    expect(groups.get('🚀 节点选择')?.proxies).toContain('⚡ 自动选择');
  });
});
