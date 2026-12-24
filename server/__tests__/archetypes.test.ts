import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ARCHETYPES } from '../../src/types/analysis.ts';
import {
  ARCHETYPE_ASSETS,
  ARCHETYPE_ASSET_LIST,
  FALLBACK_ARCHETYPE_ASSET,
  getArchetypeAsset,
  getArchetypeDroneProfile,
} from '../../src/lib/archetypeAssets.ts';
import { getArchetypeAsset as getCompatAsset } from '../../src/data/archetypes.ts';

describe('archetype assets (WebP & fallback)', () => {
  it('maps every archetype in ARCHETYPES and lists all 8 in order', () => {
    assert.equal(ARCHETYPE_ASSET_LIST.length, 8);
    assert.equal(Object.keys(ARCHETYPE_ASSETS).length, 8);
    for (const arch of ARCHETYPES) {
      const asset = ARCHETYPE_ASSETS[arch];
      assert.ok(asset, `Missing asset for ${arch}`);
      assert.equal(asset.archetype, arch);
      assert.ok(asset.tagline.length > 0);
      assert.match(asset.accentHex, /^#[0-9a-f]{6}$/i);
      const drone = getArchetypeDroneProfile(arch);
      assert.ok(drone.baseHz > 0 && drone.fifthHz > drone.baseHz);
    }
    assert.deepEqual(
      ARCHETYPE_ASSET_LIST.map((a) => a.number),
      ['01', '02', '03', '04', '05', '06', '07', '08']
    );
  });

  it('points every imageSrc and dossierBgSrc to an existing non-empty WebP under public/images/', () => {
    const projectRoot = process.cwd();
    for (const asset of ARCHETYPE_ASSET_LIST) {
      for (const relUrl of [asset.imageSrc, asset.dossierBgSrc]) {
        assert.ok(relUrl.startsWith('/images/'), `Unexpected path: ${relUrl}`);
        assert.ok(relUrl.endsWith('.webp'), `Expected .webp extension: ${relUrl}`);
        const diskPath = path.join(projectRoot, 'public', relUrl.slice(1));
        assert.ok(fs.existsSync(diskPath), `Missing file: ${diskPath}`);
        const buf = fs.readFileSync(diskPath);
        assert.ok(buf.length > 1000, `File unexpectedly small: ${diskPath} (${buf.length}B)`);
        assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `Invalid RIFF header: ${diskPath}`);
        assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', `Invalid WEBP header: ${diskPath}`);
      }
    }
  });

  it('falls back to THE MIRROR in lib/archetypeAssets and returns null in compat adapter for unknown input', () => {
    assert.equal(getArchetypeAsset('THE SHADOW').slug, 'the-shadow');
    assert.equal(getArchetypeAsset('  the persona  ').slug, 'the-persona');
    assert.equal(getArchetypeAsset('threshold guardian').slug, 'the-threshold-guardian');
    assert.equal(getArchetypeAsset('').slug, FALLBACK_ARCHETYPE_ASSET.slug);
    assert.equal(getArchetypeAsset(null).slug, FALLBACK_ARCHETYPE_ASSET.slug);
    assert.equal(getArchetypeAsset('THE UNKNOWN').slug, FALLBACK_ARCHETYPE_ASSET.slug);
    assert.equal(getCompatAsset('THE UNKNOWN'), null);
  });
});
