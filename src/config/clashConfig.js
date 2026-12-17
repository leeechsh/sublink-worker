import { CLASH_RULE_MIRROR_BASE_URL } from './ruleUrls.js';

const ALIDNS_PRIMARY_DOH = 'https://223.5.5.5/dns-query';
const BOOTSTRAP_DOH = [ALIDNS_PRIMARY_DOH, 'https://223.6.6.6/dns-query'];
const DOMESTIC_POLICY_DNS = ['system', ALIDNS_PRIMARY_DOH];
const OVERSEAS_POLICY_DOH = ['https://cloudflare-dns.com/dns-query', 'https://dns.google/dns-query'];

/**
 * Clash Configuration
 * Base configuration template for Clash client
 */

export const CLASH_CONFIG = {
	'mixed-port': 2333,
	'allow-lan': false,
	'tcp-concurrent': true,
	'mode': 'rule',
	'log-level': 'info',
	// Keep domain mappings so cached fake IPs stay valid after a restart.
	'profile': {
		'store-fake-ip': true
	},
	'geodata-mode': true,
	// Generated rules use rule providers, so GEO databases need no scheduled updates.
	'geo-auto-update': false,
	'geodata-loader': 'standard',
	'geo-update-interval': 24,
	'sniffer': {
		'enable': true,
		'override-destination': true,
		'sniff': {
			'QUIC': {
				'ports': [443]
			},
			'TLS': {
				'ports': [443, 8443]
			},
			'HTTP': {
				'ports': [80, '8080-8880'],
				'override-destination': true
			}
		},
		'force-domain': [
			'+.netflix.com',
			'+.nflxvideo.net',
			'+.amazonaws.com',
			'+.media.dssott.com'
		],
		'skip-domain': [
			'+.apple.com',
			'dlg.io.mi.com',
			'+.oray.com',
			'+.sunlogin.net'
		],
		'parse-pure-ip': true,
		'force-dns-mapping': false
	},
	'geox-url': {
		'geoip': `${CLASH_RULE_MIRROR_BASE_URL}/MetaCubeX/meta-rules-dat/release/geoip.dat`,
		'geosite': `${CLASH_RULE_MIRROR_BASE_URL}/MetaCubeX/meta-rules-dat/release/geosite.dat`,
		'mmdb': `${CLASH_RULE_MIRROR_BASE_URL}/MetaCubeX/meta-rules-dat/release/country.mmdb`,
		'asn': `${CLASH_RULE_MIRROR_BASE_URL}/xishang0128/geoip/releases/download/latest/GeoLite2-ASN.mmdb`
	},
	'rule-providers': {
		// 将由代码自动生成
	},
	'dns': {
		'enable': true,
		'ipv6': false,
		'cache-algorithm': 'arc',
		'respect-rules': true,
		'prefer-h3': false,
		'enhanced-mode': 'fake-ip',
		'fake-ip-range': '198.18.0.1/16',
		'fake-ip-filter-mode': 'rule',
		'fake-ip-filter': [
			'RULE-SET,private,real-ip',
			'RULE-SET,fake-ip-real,real-ip',
			'MATCH,fake-ip'
		],
		// Use IP endpoints so bootstrap needs no prior DNS lookup.
		'default-nameserver': BOOTSTRAP_DOH,
		'nameserver': [ALIDNS_PRIMARY_DOH, 'https://doh.pub/dns-query'],
		// Prefer the domestic DNS policy when both custom rule sets contain a domain.
		'nameserver-policy': {
			'rule-set:private': ['system'],
			'rule-set:custom-direct': DOMESTIC_POLICY_DNS,
			'rule-set:custom-proxy': OVERSEAS_POLICY_DOH,
			'rule-set:cn,geolocation-cn,apple': DOMESTIC_POLICY_DNS,
			'rule-set:geolocation-!cn': OVERSEAS_POLICY_DOH
		},
		// Resolve node hostnames before a proxy connection is available.
		'proxy-server-nameserver': BOOTSTRAP_DOH,
		'direct-nameserver': DOMESTIC_POLICY_DNS,
		'direct-nameserver-follow-policy': false

	},
		'proxies': [],
		'proxy-groups': []
	};
