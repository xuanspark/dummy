"""可选手爪采集与回放的接口回归，使用独立空数据库与软件设备。"""

from tests.test_api import wait_task


def test_arm_only_capture_does_not_require_hand_calibration(client, monkeypatch):
    program = client.post('/api/programs', json={'name': '六轴采点', 'points': []}).json()
    client.post('/api/teach/mode', json={'enabled': True})
    runtime = client.app.state.runtime
    snapshot = runtime.status()
    monkeypatch.setattr(runtime, 'status', lambda: {**snapshot, 'hand_percent': None, 'hand_calibrated': False})
    url = f'/api/programs/{program["id"]}/record'
    assert client.post(url).status_code == 422
    assert client.post(url + '?include_hand=true').status_code == 422
    assert client.post(url + '?include_hand=invalid').status_code == 422
    response = client.post(url + '?include_hand=false')
    assert response.status_code == 200
    assert response.json()['points'][0]['hand_action'] == 'none'
    assert len(response.json()['points']) == 1


def test_arm_only_replay_preserves_current_hand_without_sending_hand_command(client):
    program = client.post('/api/programs', json={'name': '不动手爪', 'points': []}).json()
    client.post('/api/teach/mode', json={'enabled': True})
    client.post(f'/api/programs/{program["id"]}/record?include_hand=false')
    client.post('/api/teach/mode', json={'enabled': False})
    device = client.app.state.runtime.device
    device.hand_percent = 67
    before = len(device.commands)
    run = client.post(f'/api/programs/{program["id"]}/run', json={'loops': 2}).json()
    wait_task(client, run['task_id'], {'succeeded'})
    assert device.hand_percent == 67
    assert not any(command.startswith('!HD') for command in device.commands[before:])


def test_mixed_capture_keeps_zero_as_valid_target_and_skips_other_hand_actions(client):
    program = client.post('/api/programs', json={'name': '混合采点', 'points': []}).json()
    client.post('/api/teach/mode', json={'enabled': True})
    url = f'/api/programs/{program["id"]}/record'
    for include_hand in ('false', 'true', 'false'):
        response = client.post(url + '?include_hand=' + include_hand)
        assert response.status_code == 200
    points = response.json()['points']
    assert [point['hand_action'] for point in points] == ['none', 'percent', 'none']
    assert points[1]['hand_percent'] == 0
    client.post('/api/teach/mode', json={'enabled': False})
    device = client.app.state.runtime.device
    device.hand_percent = 67
    before = len(device.commands)
    run = client.post(f'/api/programs/{program["id"]}/run', json={'loops': 2}).json()
    wait_task(client, run['task_id'], {'succeeded'})
    hand_commands = [command for command in device.commands[before:] if command.startswith('!HD')]
    assert hand_commands == ['!HD_POS 0.0000']
    assert device.hand_percent == 0


def test_default_capture_keeps_repeated_targets_and_replay_skips_unchanged_hand(client):
    device = client.app.state.runtime.device
    device.hand_percent = 37.2
    program = client.post('/api/programs', json={'name': '默认采集与重复目标', 'points': []}).json()
    url = f'/api/programs/{program["id"]}/record'
    client.post('/api/teach/mode', json={'enabled': True})
    for _ in range(3):
        response = client.post(url)
        assert response.status_code == 200
    points = response.json()['points']
    assert [point['hand_action'] for point in points] == ['percent'] * 3
    assert [point['hand_percent'] for point in points] == [37.2] * 3
    client.post('/api/teach/mode', json={'enabled': False})
    device.hand_percent = 67
    before = len(device.commands)
    run = client.post(f'/api/programs/{program["id"]}/run', json={'loops': 2}).json()
    wait_task(client, run['task_id'], {'succeeded'})
    assert [command for command in device.commands[before:] if command.startswith('!HD')] == ['!HD_POS 37.0000']
    # 同一程序再次回放前反馈被改变，应重新执行，而非依赖上次目标缓存。
    device.hand_percent = 45
    before = len(device.commands)
    run = client.post(f'/api/programs/{program["id"]}/run', json={'loops': 2}).json()
    wait_task(client, run['task_id'], {'succeeded'})
    assert [command for command in device.commands[before:] if command.startswith('!HD')] == ['!HD_POS 37.0000']
    assert client.get(f'/api/programs/{program["id"]}').json()['points'] == points
