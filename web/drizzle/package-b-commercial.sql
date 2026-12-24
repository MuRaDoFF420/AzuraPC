-- Applied inside the protected migration transaction.
CREATE FUNCTION catalog.search_commercial(p_session text,p_query text,p_category text,p_state text,p_offset integer)
RETURNS TABLE(id uuid,"canonicalId" uuid,manufacturer text,model text,category text,
  "publicationStatus" text,"priceQepik" integer,"stockQuantity" integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM public.session s JOIN public."user" u ON u.id=s.user_id
    WHERE s.id=p_session AND s.expires_at>statement_timestamp() AND u.role='admin') THEN
    RAISE EXCEPTION 'Administrator required' USING ERRCODE='42501';
  END IF;
  RETURN QUERY SELECT p.id,c.id,c.manufacturer,c.model,c.category::text,p.publication_status,p.price_qepik,p.stock_quantity
    FROM catalog.canonical_component c LEFT JOIN catalog.store_product p ON p.canonical_id=c.id
    WHERE (p.id IS NOT NULL OR c.status='verified') AND (p_category='' OR c.category::text=p_category)
      AND strpos(lower(c.manufacturer || ' ' || c.model),lower(left(p_query,120)))>0
      AND CASE p_state WHEN 'reference' THEN p.id IS NULL WHEN 'priced' THEN p.price_qepik IS NOT NULL
        WHEN 'unpriced' THEN p.price_qepik IS NULL WHEN 'out-of-stock' THEN p.stock_quantity=0
        WHEN 'all' THEN true ELSE p.id IS NOT NULL END
    ORDER BY lower(c.manufacturer),lower(c.model),c.id LIMIT 21 OFFSET greatest(0,least(p_offset,100000));
END $$;
REVOKE ALL ON FUNCTION catalog.search_commercial(text,text,text,text,integer) FROM PUBLIC;
GRANT CREATE ON SCHEMA catalog TO azurapc_publication_owner;
ALTER FUNCTION catalog.search_commercial(text,text,text,text,integer) OWNER TO azurapc_publication_owner;
REVOKE CREATE ON SCHEMA catalog FROM azurapc_publication_owner;
GRANT EXECUTE ON FUNCTION catalog.search_commercial(text,text,text,text,integer) TO azurapc_runtime;
