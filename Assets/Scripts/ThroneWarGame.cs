using System.Collections;
using UnityEngine;
using UnityEngine.UI;

public class ThroneWarGame : MonoBehaviour
{
    public static ThroneWarGame Instance { get; private set; }

    private int defeatedEnemies;
    private Text statusText;
    private float restartDelay = 2f;

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    private static void AutoStart()
    {
        new GameObject("ThroneWar").AddComponent<ThroneWarGame>();
    }

    private void Awake()
    {
        Instance = this;
        CreateGame();
    }

    private void CreateGame()
    {
        Camera camera = Camera.main;
        if (camera == null)
        {
            GameObject cameraObject = new GameObject("Main Camera");
            cameraObject.tag = "MainCamera";
            cameraObject.AddComponent<Camera>();
            camera = cameraObject.GetComponent<Camera>();
        }
        camera.orthographic = true;
        camera.orthographicSize = 7f;
        camera.backgroundColor = new Color(0.08f, 0.1f, 0.13f);

        CreateArena();
        PlayerController player = CreatePlayer();
        CreateEnemies(5);
        CreateUI(player);
    }

    private void CreateArena()
    {
        GameObject arena = new GameObject("Arena");
        SpriteRenderer renderer = arena.AddComponent<SpriteRenderer>();
        renderer.sprite = CreateSprite(new Color(0.16f, 0.19f, 0.22f), 128);
        arena.transform.localScale = new Vector3(16f, 16f, 1f);
    }

    private PlayerController CreatePlayer()
    {
        GameObject playerObject = CreateCharacter("Player", new Color(0.2f, 0.55f, 1f), 0.75f);
        playerObject.tag = "Player";
        playerObject.transform.position = Vector3.zero;
        playerObject.AddComponent<Health>().Restore();
        return playerObject.AddComponent<PlayerController>();
    }

    private void CreateEnemies(int count)
    {
        for (int i = 0; i < count; i++)
        {
            float angle = i * Mathf.PI * 2f / count;
            Vector3 position = new Vector3(Mathf.Cos(angle) * 5f, Mathf.Sin(angle) * 5f, 0f);
            GameObject enemy = CreateCharacter("Enemy " + (i + 1), new Color(0.75f, 0.2f, 0.18f), 0.65f);
            enemy.tag = "Enemy";
            enemy.transform.position = position;
            enemy.AddComponent<Health>();
            enemy.AddComponent<EnemyController>();
        }
    }

    private GameObject CreateCharacter(string name, Color color, float size)
    {
        GameObject character = new GameObject(name);
        SpriteRenderer renderer = character.AddComponent<SpriteRenderer>();
        renderer.sprite = CreateSprite(color, 64);
        character.transform.localScale = new Vector3(size, size, 1f);

        Rigidbody2D body = character.AddComponent<Rigidbody2D>();
        body.gravityScale = 0f;
        body.freezeRotation = true;
        body.linearDamping = 8f;

        CircleCollider2D collider = character.AddComponent<CircleCollider2D>();
        collider.radius = 0.45f;
        return character;
    }

    private Sprite CreateSprite(Color color, int resolution)
    {
        Texture2D texture = new Texture2D(resolution, resolution);
        for (int y = 0; y < resolution; y++)
            for (int x = 0; x < resolution; x++)
                texture.SetPixel(x, y, color);
        texture.Apply();
        texture.filterMode = FilterMode.Point;
        return Sprite.Create(texture, new Rect(0, 0, resolution, resolution), new Vector2(0.5f, 0.5f), resolution);
    }

    private void CreateUI(PlayerController player)
    {
        GameObject canvasObject = new GameObject("Canvas");
        Canvas canvas = canvasObject.AddComponent<Canvas>();
        canvas.renderMode = RenderMode.ScreenSpaceOverlay;
        CanvasScaler scaler = canvasObject.AddComponent<CanvasScaler>();
        scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
        scaler.referenceResolution = new Vector2(1080f, 1920f);
        scaler.matchWidthOrHeight = 0.5f;
        canvasObject.AddComponent<GraphicRaycaster>();

        RectTransform baseRect = CreateCircle(canvasObject.transform, "Joystick Base", new Vector2(230f, 230f),
            new Vector2(220f, 220f), new Color(0.15f, 0.15f, 0.15f, 0.65f));
        RectTransform handleRect = CreateCircle(canvasObject.transform, "Joystick Handle", new Vector2(92f, 92f),
            new Vector2(220f, 220f), new Color(0.7f, 0.7f, 0.7f, 0.9f));

        MobileControls controls = gameObject.AddComponent<MobileControls>();
        controls.Configure(player, baseRect, handleRect);

        Button attackButton = CreateButton(canvasObject.transform, "Attack", new Vector2(850f, 240f),
            new Vector2(210f, 210f), new Color(0.78f, 0.18f, 0.18f, 0.9f));
        attackButton.onClick.AddListener(player.Attack);

        statusText = CreateText(canvasObject.transform, "Throne War", new Vector2(540f, 1760f), 54);
    }

    private RectTransform CreateCircle(Transform parent, string name, Vector2 size, Vector2 position, Color color)
    {
        GameObject objectWithImage = new GameObject(name);
        objectWithImage.transform.SetParent(parent, false);
        RectTransform rect = objectWithImage.AddComponent<RectTransform>();
        rect.sizeDelta = size;
        rect.anchorMin = rect.anchorMax = new Vector2(0f, 0f);
        rect.anchoredPosition = position;

        Image image = objectWithImage.AddComponent<Image>();
        image.sprite = CreateSprite(color, 64);
        image.color = color;
        return rect;
    }

    private Button CreateButton(Transform parent, string label, Vector2 position, Vector2 size, Color color)
    {
        GameObject buttonObject = new GameObject(label + " Button");
        buttonObject.transform.SetParent(parent, false);
        RectTransform rect = buttonObject.AddComponent<RectTransform>();
        rect.sizeDelta = size;
        rect.anchorMin = rect.anchorMax = new Vector2(0f, 0f);
        rect.anchoredPosition = position;

        Image image = buttonObject.AddComponent<Image>();
        image.sprite = CreateSprite(color, 64);
        image.color = color;
        Button button = buttonObject.AddComponent<Button>();

        Text text = CreateText(buttonObject.transform, label, size * 0.5f, 42);
        text.rectTransform.anchorMin = text.rectTransform.anchorMax = new Vector2(0.5f, 0.5f);
        text.rectTransform.anchoredPosition = Vector2.zero;
        return button;
    }

    private Text CreateText(Transform parent, string text, Vector2 position, int fontSize)
    {
        GameObject textObject = new GameObject("Text");
        textObject.transform.SetParent(parent, false);
        Text uiText = textObject.AddComponent<Text>();
        uiText.text = text;
        uiText.font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
        uiText.fontSize = fontSize;
        uiText.alignment = TextAnchor.MiddleCenter;
        uiText.color = Color.white;
        RectTransform rect = uiText.rectTransform;
        rect.sizeDelta = new Vector2(700f, 120f);
        rect.anchorMin = rect.anchorMax = new Vector2(0.5f, 1f);
        rect.anchoredPosition = position - new Vector2(540f, 960f);
        return uiText;
    }

    public void RegisterEnemyDefeated()
    {
        defeatedEnemies++;
        if (statusText != null)
            statusText.text = "Enemies defeated: " + defeatedEnemies;

        if (defeatedEnemies >= 5)
            StartCoroutine(NextWave());
    }

    private IEnumerator NextWave()
    {
        defeatedEnemies = 0;
        yield return new WaitForSeconds(1f);
        if (statusText != null)
            statusText.text = "New wave!";
        CreateEnemies(5);
    }

    public void RestartAfterDelay()
    {
        StartCoroutine(Restart());
    }

    private IEnumerator Restart()
    {
        yield return new WaitForSeconds(restartDelay);
        GameObject playerObject = GameObject.FindGameObjectWithTag("Player");
        if (playerObject != null)
        {
            playerObject.transform.position = Vector3.zero;
            playerObject.SetActive(true);
            Health health = playerObject.GetComponent<Health>();
            if (health != null)
                health.Restore();
        }

        foreach (GameObject enemy in GameObject.FindGameObjectsWithTag("Enemy"))
            Destroy(enemy);

        defeatedEnemies = 0;
        CreateEnemies(5);
        if (statusText != null)
            statusText.text = "Throne War";
    }
}
