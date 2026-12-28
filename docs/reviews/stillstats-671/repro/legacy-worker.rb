require 'yaml'
require 'open3'
require 'json'

# Run the rollback decision and API poll locally. Use an already fetched release tag and
# a matching API answer. No registry, webhook, network or production database operations.
jobs = YAML.safe_load_file('.github/workflows/rollback.yml').fetch('jobs')
checks = jobs.fetch('check').fetch('steps')
steps = jobs.fetch('rollback').fetch('steps')
version = '2026.12.26'
commit = IO.popen(['git', 'rev-parse', '--verify', "refs/tags/#{version}^{commit}"], &:read).strip
abort "Fetch the release tag #{version} first" unless $?.success?
env = {
  'VERSION' => version, 'COMMIT' => commit, 'GITHUB_OUTPUT' => '/dev/stdout',
  'API_ANSWER' => JSON.generate(version: version, commit: commit[0, 7])
}
local_inputs = <<~BASH
  git() {
    if [ "$1" = fetch ]; then command git cat-file -e "refs/tags/$VERSION^{commit}"
    else command git "$@"; fi
  }
  curl() { echo "$API_ANSWER"; }
BASH
def run_step(env, inputs, step)
  output, status = Open3.capture2(env, 'bash', '-e', '-c', inputs + step.fetch('run'))
  puts output
  abort "Step failed: #{step['name']}" unless status.success?
  output
end
run_step(env, local_inputs, checks.find { |step| step['id'] == 'rule' })
probe = checks.find { |step| step['id'] == 'worker' }
if probe
  output = run_step(env, local_inputs, probe)
  records = output[/^records-start=(true|false)$/, 1] or abort 'Missing worker decision'
end
api = steps.index { |step| step['run']&.include?('/api/client-settings') }
run_step(env, local_inputs, steps.fetch(api))
enabled = steps.drop(api + 1).select do |step|
  case step['if']
  when nil then true
  when /\Aneeds\.check\.outputs\.records-start == '(true|false)'\z/ then records == $1
  else abort "Unrecognized condition: #{step['if']}"
  end
end
puts "Enabled steps after API success: #{enabled.map { |s| s['name'] }.inspect}"
abort 'No worker verification or failure step for this rollback' if enabled.none? { |s| s['run'] }
