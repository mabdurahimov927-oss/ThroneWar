using UnityEngine;

[RequireComponent(typeof(Rigidbody2D))]
public class EnemyController : MonoBehaviour
{
    [SerializeField] private float moveSpeed = 2.2f;
    [SerializeField] private float damage = 10f;
    [SerializeField] private float attackRange = 0.9f;
    [SerializeField] private float attackCooldown = 1f;

    private Rigidbody2D body;
    private Transform player;
    private float cooldownRemaining;

    private void Awake()
    {
        body = GetComponent<Rigidbody2D>();
    }

    private void Start()
    {
        GameObject playerObject = GameObject.FindGameObjectWithTag("Player");
        if (playerObject != null)
            player = playerObject.transform;
    }

    private void Update()
    {
        cooldownRemaining -= Time.deltaTime;
        if (player == null)
            return;

        Vector2 toPlayer = player.position - transform.position;
        if (toPlayer.magnitude <= attackRange)
        {
            body.linearVelocity = Vector2.zero;
            if (cooldownRemaining <= 0f)
            {
                cooldownRemaining = attackCooldown;
                Health health = player.GetComponent<Health>();
                if (health != null)
                    health.TakeDamage(damage);
            }
        }
        else
        {
            body.linearVelocity = toPlayer.normalized * moveSpeed;
        }
    }
}
