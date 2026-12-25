import { describe, expect, it } from 'vitest';
import yaml from 'js-yaml';
import { CLASH_CONFIG } from '../src/config/clashConfig.js';
import { ClashConfigBuilder } from '../src/builders/ClashConfigBuilder.js';
import { generateClashRuleSets, generateRules } from '../src/config/ruleGenerators.js';
import { emitClashRules } from '../src/builders/helpers/clashConfigUtils.js';

const translate = key => key.replace('outboundNames.', '');

describe('Clash DNS and routing defaults', () => {
    it('uses the independent mirror for every GEO database', () => {
        expect(CLASH_CONFIG['geox-url']).toEqual({
            geoip: 'https://gh.ieee.dpdns.org/MetaCubeX/meta-rules-dat/release/geoip.dat',
            geosite: 'https://gh.ieee.dpdns.org/MetaCubeX/meta-rules-dat/release/geosite.dat',
            mmdb: 'https://gh.ieee.dpdns.org/MetaCubeX/meta-rules-dat/release/country.mmdb',
            asn: 'https://gh.ieee.dpdns.org/xishang0128/geoip/releases/download/latest/GeoLite2-ASN.mmdb'
        });
    });
    it('persists fake IPs and disables unused GEO database updates', async () => {
        const builder = new ClashConfigBuilder('', 'balanced', [], null, 'zh-CN', 'mihomo');
        const config = yaml.load(await builder.build());

        expect(config.profile).toEqual({ 'store-fake-ip': true });
        expect(config['geo-auto-update']).toBe(false);
    });

    it('emits unbound overseas default DoH, independent direct DNS and ordered DNS policies', async () => {
        const builder = new ClashConfigBuilder('', 'balanced', [], null, 'zh-CN', 'mihomo');
        const { dns, rules } = yaml.load(await builder.build());
        const bootstrap = ['https://223.5.5.5/dns-query', 'https://223.6.6.6/dns-query'];
        const domesticPolicy = bootstrap.map(url => `${url}#DIRECT`);
        const overseasPolicy = ['https://1.1.1.1/dns-query', 'https://8.8.8.8/dns-query'];

        expect(dns.enable).toBe(true);
        expect(dns.ipv6).toBe(false);
        expect(dns['cache-algorithm']).toBe('arc');
        expect(dns['respect-rules']).toBe(true);
        expect(dns['prefer-h3']).toBe(false);
        expect(dns['enhanced-mode']).toBe('fake-ip');
        expect(dns['fake-ip-range']).toBe('198.18.0.1/16');
        expect(dns['fake-ip-filter-mode']).toBe('rule');
        expect(dns['fake-ip-filter']).toEqual([
            'RULE-SET,private,real-ip',
            'RULE-SET,fake-ip-real,real-ip',
            'MATCH,fake-ip'
        ]);
        expect(Object.entries(dns['nameserver-policy'])).toEqual([
            ['rule-set:private', ['system']],
            ['rule-set:custom-direct', domesticPolicy],
            ['rule-set:custom-proxy', overseasPolicy],
            ['rule-set:cn,geolocation-cn,apple', domesticPolicy]
        ]);
        expect(dns['default-nameserver']).toEqual(bootstrap);
        expect(dns['nameserver']).toEqual(overseasPolicy);
        expect(dns['proxy-server-nameserver']).toEqual(domesticPolicy);
        expect(dns['direct-nameserver']).toEqual(domesticPolicy);
        expect(dns).not.toHaveProperty('direct-nameserver-follow-policy');
        expect(rules).toContainEqual(expect.stringMatching(/^RULE-SET,geolocation-!cn,/));
    });

    it('enables Clash sniffer with the configured protocol and domain policies', () => {
        const { sniffer } = CLASH_CONFIG;

        expect(sniffer.enable).toBe(true);
        expect(sniffer['override-destination']).toBe(true);
        expect(sniffer.sniff.QUIC.ports).toEqual([443]);
        expect(sniffer.sniff.TLS.ports).toEqual([443, 8443]);
        expect(sniffer.sniff.HTTP.ports).toEqual([80, '8080-8880']);
        expect(sniffer.sniff.HTTP['override-destination']).toBe(true);
        expect(sniffer['force-domain']).toEqual([
            '+.netflix.com',
            '+.nflxvideo.net',
            '+.amazonaws.com',
            '+.media.dssott.com'
        ]);
        expect(sniffer['skip-domain']).toEqual([
            '+.apple.com',
            'dlg.io.mi.com',
            '+.oray.com',
            '+.sunlogin.net'
        ]);
        expect(sniffer['parse-pure-ip']).toBe(true);
        expect(sniffer['force-dns-mapping']).toBe(false);
    });

    it.each([['mihomo', 'mrs'], ['Clash/1.0', 'yaml']])(
        'emits a DNS-only classical provider for %s without changing the custom-direct format',
        async (userAgent, customDirectFormat) => {
            const builder = new ClashConfigBuilder('', 'balanced', [], null, 'zh-CN', userAgent);
            const config = yaml.load(await builder.build());
            const providers = config['rule-providers'];

            expect(config.dns['fake-ip-filter']).toContain('RULE-SET,fake-ip-real,real-ip');
            expect(providers['fake-ip-real']).toMatchObject({
                type: 'http',
                behavior: 'classical',
                format: 'yaml',
                url: 'https://gh.ieee.dpdns.org/leeechsh/meta-custom-rules-dat/meta/geosite/fake-ip-real.yaml'
            });
            expect(providers['custom-direct'].format).toBe(customDirectFormat);
            expect(config.rules.some(rule => rule.includes('fake-ip-real'))).toBe(false);
        }
    );

    it('puts custom proxy rules before custom direct rules while prioritizing private traffic', () => {
        const rules = emitClashRules(generateRules('minimal'), translate);

        expect(rules.slice(0, 4)).toEqual([
            'RULE-SET,private,Private',
            'RULE-SET,private-ip,Private,no-resolve',
            'RULE-SET,custom-proxy,Custom Proxy',
            'RULE-SET,custom-direct,Custom Direct'
        ]);
        expect(rules.indexOf('RULE-SET,private-ip,Private,no-resolve'))
            .toBeLessThan(rules.indexOf('RULE-SET,cn-ip,Location:CN'));
    });

    it('resolves unlisted domains only for the China IP rule', () => {
        const ipRules = emitClashRules(generateRules('balanced'), translate)
            .filter(rule => /^RULE-SET,[^,]+-ip,/.test(rule));

        expect(ipRules).toContain('RULE-SET,cn-ip,Location:CN');
        expect(ipRules.filter(rule => !rule.endsWith(',no-resolve'))).toEqual(['RULE-SET,cn-ip,Location:CN']);
    });

    it('keeps unmatched traffic direct when the China rules are not selected', async () => {
        const builder = new ClashConfigBuilder('', ['Github'], [], null, 'zh-CN', 'mihomo');
        const config = yaml.load(await builder.build());

        expect(config['proxy-groups'].find(group => group.name === '🐟 漏网之鱼').proxies[0]).toBe('DIRECT');
    });

    it.each(['blacklist', 'rule'])('keeps ordered fake IP rules when a subscription uses %s mode', async mode => {
        const input = yaml.dump({
            proxies: [{ name: 'Node-A', type: 'ss', server: 'a.example.com', port: 443, cipher: 'aes-128-gcm', password: 'test' }],
            dns: {
                nameserver: ['1.1.1.1'],
                'fake-ip-filter-mode': mode,
                'fake-ip-filter': mode === 'rule' ? ['DOMAIN-SUFFIX,lan,real-ip', 'MATCH,fake-ip'] : ['*.lan']
            }
        });
        const { dns, rules } = yaml.load(await new ClashConfigBuilder(input, 'minimal', [], null, 'zh-CN', 'mihomo').build());

        expect(dns['fake-ip-filter-mode']).toBe('rule');
        expect(dns['fake-ip-filter']).toEqual(CLASH_CONFIG.dns['fake-ip-filter']);
        expect(dns.nameserver).toContain('1.1.1.1');
    });

    it('uses the independent Cloudflare rule mirror', () => {
        const providers = generateClashRuleSets('minimal').site_rule_providers;

        expect(providers.private.url).toBe('https://gh.ieee.dpdns.org/MetaCubeX/meta-rules-dat/meta/geo/geosite/private.mrs');
        const all = generateClashRuleSets('balanced');
        expect([...Object.values(all.site_rule_providers), ...Object.values(all.ip_rule_providers)]
            .every(provider => provider.url.startsWith('https://gh.ieee.dpdns.org/'))).toBe(true);
        expect(Object.values(providers).every(provider => !provider.url.includes('gh-proxy'))).toBe(true);
        const legacy = generateClashRuleSets('balanced', [], false);
        expect(legacy.site_rule_providers.private.url).toBe('https://gh.ieee.dpdns.org/MetaCubeX/meta-rules-dat/meta/geo/geosite/private.yaml');
        expect(legacy.ip_rule_providers['cn-ip'].url).toBe('https://gh.ieee.dpdns.org/MetaCubeX/meta-rules-dat/meta/geo/geoip/cn.yaml');
    });

    it('includes providers for default and overridden fake IP rules', () => {
        const providers = generateClashRuleSets(['Non-China']).site_rule_providers;

        expect(providers).toHaveProperty('private');
        expect(providers).toHaveProperty('custom-direct');
        expect(providers).toHaveProperty('fake-ip-real');
    });

    it('keeps DNS policy providers available without enabling their routing rules', async () => {
        const builder = new ClashConfigBuilder('', ['Github'], [], null, 'zh-CN', 'mihomo');
        const config = yaml.load(await builder.build());

        for (const name of ['private', 'custom-direct', 'custom-proxy', 'cn', 'geolocation-cn', 'apple']) {
            expect(config['rule-providers'][name]).toMatchObject({ behavior: 'domain', format: 'mrs' });
            expect(config.rules.some(rule => rule.startsWith(`RULE-SET,${name},`))).toBe(false);
        }
        expect(config['rule-providers']).not.toHaveProperty('geolocation-!cn');
        expect(config['rule-providers']).not.toHaveProperty('microsoft');
    });

    it('keeps providers referenced by a saved DNS policy that used the previous defaults', async () => {
        const nameserverPolicy = {
            'rule-set:cn,private,apple': ['https://223.5.5.5/dns-query#DIRECT'],
            'rule-set:microsoft': ['https://cloudflare-dns.com/dns-query'],
            'rule-set:geolocation-!cn': ['https://dns.google/dns-query']
        };
        const base = { ...CLASH_CONFIG, dns: { ...CLASH_CONFIG.dns, 'nameserver-policy': nameserverPolicy } };
        const builder = new ClashConfigBuilder('', ['Github'], [], base, 'zh-CN', 'mihomo');
        const config = yaml.load(await builder.build());

        expect(config.dns['nameserver-policy']).toEqual(nameserverPolicy);
        expect(config['rule-providers']).toHaveProperty('microsoft');
        expect(config['rule-providers']).toHaveProperty('geolocation-!cn');
    });
});
