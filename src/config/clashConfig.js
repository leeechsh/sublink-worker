import { CLASH_RULE_MIRROR_BASE_URL } from './ruleUrls.js';

const ALIDNS_PRIMARY_DOH = 'https://223.5.5.5/dns-query';
const BOOTSTRAP_DOH = [ALIDNS_PRIMARY_DOH, 'https://223.6.6.6/dns-query'];
const DOMESTIC_DOH = [`${ALIDNS_PRIMARY_DOH}#DIRECT`, 'https://doh.pub/dns-query#DIRECT'];
const OVERSEAS_DOH = ['https://cloudflare-dns.com/dns-query', 'https://dns.google/dns-query'];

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
	'geodata-mode': true,
	'geo-auto-update': true,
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
			'+.sunlogin.net',
			'+.push.apple.com'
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
		'enhanced-mode': 'fake-ip',
		'fake-ip-filter-mode': 'rule',
		'fake-ip-filter': [
			'RULE-SET,private,real-ip',
			'RULE-SET,fake-ip-real,real-ip',
			'MATCH,fake-ip'
		],
		// Use IP endpoints so bootstrap needs no prior DNS lookup.
		'default-nameserver': BOOTSTRAP_DOH,
		'nameserver': DOMESTIC_DOH,
		// Prefer domestic DNS for domains shared by the CN and Microsoft rule sets.
		'nameserver-policy': {
			'rule-set:cn,private,apple': DOMESTIC_DOH,
			'rule-set:microsoft': OVERSEAS_DOH,
			'rule-set:geolocation-!cn': OVERSEAS_DOH
		},
		// Resolve node hostnames before a proxy connection is available.
		'proxy-server-nameserver': BOOTSTRAP_DOH.map(url => `${url}#DIRECT`),
		'direct-nameserver': DOMESTIC_DOH,
		// Keep DIRECT resolution consistent with domain-specific DNS policies.
		'direct-nameserver-follow-policy': true

	},
		'proxies': [],
		'proxy-groups': []
	};
