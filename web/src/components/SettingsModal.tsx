import { useEffect, useState, type FormEvent } from 'react';
import type { AIHostConfig, UserProfile } from '../types/ebook';
import { getUser, request, submit } from '../api/client';
import { Modal } from './Modal';

const engines: Record<AIHostConfig['kind'], string> = {
  'codex-cli': 'Codex CLI',
  'claude-cli': 'Claude Code CLI',
  'antigravity-cli': 'Antigravity CLI',
  'custom-cli': '自定义 CLI',
  'openai-api': 'OpenAI / 兼容网关',
  'anthropic-api': 'Anthropic API',
  'gemini-api': 'Gemini API'
};
function domains(s: string) {
  return s
    .split(/[,，]/)
    .map((x) => x.trim())
    .filter(Boolean);
}
export function SettingsModal({ close, saved }: { close: () => void; saved: () => void }) {
  const [tab, setTab] = useState('profile'),
    [profile, setProfile] = useState<UserProfile>(),
    [host, setHost] = useState<AIHostConfig>();
  const [learning, setLearning] = useState(''),
    [familiar, setFamiliar] = useState(''),
    [args, setArgs] = useState('');
  const [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([getUser(), request<AIHostConfig>('/settings/ai')])
      .then(([u, h]) => {
        if (!active) return;
        setProfile(u.profile);
        setLearning(u.profile.learningDomains.join(', '));
        setFamiliar(u.profile.familiarDomains.join(', '));
        setHost(h);
        setArgs(h.cliArgsTemplate ? JSON.stringify(h.cliArgsTemplate) : '');
      })
      .catch((e) => {
        if (active) setStatus(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  function config(): AIHostConfig {
    if (!host) throw new Error('引擎尚未载入');
    const result = { ...host };
    if (!host.kind.endsWith('-api') && args.trim()) {
      const parsed = JSON.parse(args);
      if (!Array.isArray(parsed) || !parsed.every((v) => typeof v === 'string'))
        throw new Error('命令参数必须是 JSON 字符串数组');
      result.cliArgsTemplate = parsed;
    } else delete result.cliArgsTemplate;
    return result;
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus('');
    try {
      if (tab === 'profile' && profile)
        await submit(
          '/user/profile',
          {
            englishLevel: profile.englishLevel,
            learningDomains: domains(learning),
            familiarDomains: domains(familiar),
            annotationPreferences: profile.annotationPreferences
          },
          'PUT'
        );
      else await submit('/settings/ai', config(), 'PUT');
      saved();
      close();
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function check() {
    setBusy(true);
    setStatus('测试连接中…');
    try {
      const r = await submit<{ ok: boolean; detail: string; latencyMs: number }>(
        '/settings/ai/test',
        config()
      );
      setStatus((r.ok ? '连接成功 · ' : '连接失败 · ') + r.detail + ' · ' + r.latencyMs + ' ms');
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="书房设置" close={close}>
      <form onSubmit={save}>
        <div className="lib-tabs">
          {[
            ['profile', '读者画像'],
            ['engine', 'AI 编译引擎']
          ].map(([k, t]) => (
            <button
              className={'lib-tab ' + (k === tab ? 'active' : '')}
              type="button"
              key={k}
              onClick={() => {
                setTab(k);
                setStatus('');
              }}
            >
              {t}
            </button>
          ))}
        </div>
        {tab === 'profile' && profile && (
          <>
            <label>
              英语水平
              <input
                required
                className="modal-input"
                value={profile.englishLevel}
                onChange={(e) => setProfile({ ...profile, englishLevel: e.target.value })}
              />
            </label>
            <label>
              学习领域（逗号分隔）
              <input className="modal-input" value={learning} onChange={(e) => setLearning(e.target.value)} />
            </label>
            <label>
              熟悉领域（逗号分隔）
              <input className="modal-input" value={familiar} onChange={(e) => setFamiliar(e.target.value)} />
            </label>
            {(['termDensity', 'vocabDensity'] as const).map((k, i) => (
              <label key={k}>
                {i ? '语境词标注密度' : '专业词标注密度'}
                <input
                  required
                  className="modal-input"
                  value={profile.annotationPreferences[k]}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      annotationPreferences: { ...profile.annotationPreferences, [k]: e.target.value }
                    })
                  }
                />
              </label>
            ))}
            <label>
              <input
                type="checkbox"
                checked={profile.annotationPreferences.useFamiliarAnalogies}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    annotationPreferences: {
                      ...profile.annotationPreferences,
                      useFamiliarAnalogies: e.target.checked
                    }
                  })
                }
              />{' '}
              使用熟悉领域的类比
            </label>
          </>
        )}
        {tab === 'engine' && host && (
          <>
            <label>
              编译引擎
              <select
                className="modal-input"
                value={host.kind}
                onChange={(e) => {
                  setHost({ kind: e.target.value as AIHostConfig['kind'] });
                  setArgs('');
                  setStatus('');
                }}
              >
                {Object.entries(engines).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              模型（可选）
              <input
                className="modal-input"
                value={host.model || ''}
                onChange={(e) => setHost({ ...host, model: e.target.value || undefined })}
              />
            </label>
            {host.kind.endsWith('-api') ? (
              <>
                <label>
                  API 地址（可选）
                  <input
                    className="modal-input"
                    type="url"
                    value={host.baseUrl || ''}
                    onChange={(e) => setHost({ ...host, baseUrl: e.target.value || undefined })}
                  />
                </label>
                <label>
                  密钥环境变量名
                  <input
                    className="modal-input"
                    placeholder="例如 OPENAI_API_KEY"
                    value={host.apiKeyEnv || ''}
                    onChange={(e) => setHost({ ...host, apiKeyEnv: e.target.value || undefined })}
                  />
                </label>
              </>
            ) : (
              <>
                <label>
                  可执行文件
                  <input
                    className="modal-input"
                    required={host.kind === 'custom-cli'}
                    placeholder="留空使用默认程序"
                    value={host.cliBinary || ''}
                    onChange={(e) => setHost({ ...host, cliBinary: e.target.value || undefined })}
                  />
                </label>
                <label>
                  命令参数（JSON 数组，可选）
                  <textarea
                    className="modal-input"
                    value={args}
                    onChange={(e) => setArgs(e.target.value)}
                    placeholder={'["{{prompt}}"]'}
                  />
                </label>
              </>
            )}
          </>
        )}
        {status && <p role="status">{status}</p>}
        <footer>
          {tab === 'engine' && (
            <button type="button" className="quiet-btn" disabled={busy || !host} onClick={check}>
              测试连接
            </button>
          )}
          <button className="quiet-btn primary" disabled={busy || !profile || !host}>
            保存
          </button>
        </footer>
      </form>
    </Modal>
  );
}
