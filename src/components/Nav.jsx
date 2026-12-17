import React from 'react'
import { Link } from 'react-router-dom'

export default function Nav(){
  return (
    <nav style={{padding:12}}>
      <Link to="/">Dashboard</Link> | <Link to="/clients">Clients</Link>
    </nav>
  )
}
